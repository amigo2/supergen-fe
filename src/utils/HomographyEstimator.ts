export interface Point {
    x: number;
    y: number;
}

export interface Match {
    queryIdx: number; // Index in query keypoints
    trainIdx: number; // Index in reference keypoints
    score: number;
}

/**
 * Homography Estimator using RANSAC and DLT (Direct Linear Transform)
 * implemented in pure TypeScript to avoid heavy dependencies like OpenCV.
 */
export class HomographyEstimator {
    /**
     * Estimates the Homography matrix H that maps srcPoints to dstPoints (dst = H * src).
     * Uses RANSAC to be robust against outliers.
     *
     * @param srcPoints Reference points (source)
     * @param dstPoints Query points (destination)
     * @param threshold RANSAC inlier threshold (in normalized 0-1 units)
     * @param maxIters Maximum RANSAC iterations
     */
    public static findHomography(
        srcPoints: Point[],
        dstPoints: Point[],
        threshold: number = 0.005, // Tightened for better accuracy (0.005 of 640 is ~3px)
        maxIters: number = 1000
    ): { H: number[] | null; inliers: boolean[] } {
        if (srcPoints.length < 4 || dstPoints.length < 4 || srcPoints.length !== dstPoints.length) {
            return { H: null, inliers: [] };
        }

        const n = srcPoints.length;
        let bestH: number[] | null = null;
        let maxInliers = 0;
        let bestInlierMask: boolean[] = new Array(n).fill(false);

        // RANSAC Loop
        for (let iter = 0; iter < maxIters; iter++) {
            const indices = this.getRandomIndices(n, 4);
            const srcSubset = indices.map((i) => srcPoints[i]);
            const dstSubset = indices.map((i) => dstPoints[i]);

            const H = this.computeDLT(srcSubset, dstSubset);
            if (!H) continue;

            let inlierCount = 0;
            const currentInliers = new Array(n).fill(false);

            for (let i = 0; i < n; i++) {
                const warped = this.warpPoint(H, srcPoints[i]);
                const distSq =
                    (warped.x - dstPoints[i].x) ** 2 + (warped.y - dstPoints[i].y) ** 2;

                if (distSq < threshold * threshold) {
                    inlierCount++;
                    currentInliers[i] = true;
                }
            }

            if (inlierCount > maxInliers) {
                maxInliers = inlierCount;
                bestH = H;
                bestInlierMask = currentInliers;
            }
        }

        // Final Refinement using ALL inliers (Least Squares)
        if (bestInlierMask.filter(v => v).length >= 4) {
            const refinedSrc = srcPoints.filter((_, i) => bestInlierMask[i]);
            const refinedDst = dstPoints.filter((_, i) => bestInlierMask[i]);
            const refinedH = this.computeDLT(refinedSrc, refinedDst);
            if (refinedH) bestH = refinedH;
        }

        return { H: bestH, inliers: bestInlierMask };
    }

    /**
     * Warps a single point using the Homography matrix H.
     * Assumes H is a flattened 3x3 matrix (row-major).
     */
    public static warpPoint(H: number[], point: Point): Point {
        const x = point.x;
        const y = point.y;

        const w = H[6] * x + H[7] * y + H[8];
        const newX = (H[0] * x + H[1] * y + H[2]) / w;
        const newY = (H[3] * x + H[4] * y + H[5]) / w;

        return { x: newX, y: newY };
    }

    /**
     * Warps a list of polygons (list of points).
     */
    public static warpPolygons(H: number[], polygons: number[][][]): number[][][] {
        return polygons.map((poly) =>
            poly.map((pt) => {
                const warped = this.warpPoint(H, { x: pt[0], y: pt[1] });
                return [warped.x, warped.y];
            })
        );
    }

    // --- Private Helpers ---

    /**
     * Computes the Homography matrix using normalized DLT.
     */
    private static computeDLT(src: Point[], dst: Point[]): number[] | null {
        const n = src.length;
        if (n < 4) return null;

        // 1. Normalize points for numerical stability
        const { pts: srcNorm, T: Tsrc } = this.normalizePoints(src);
        const { pts: dstNorm, T: Tdst } = this.normalizePoints(dst);

        // 2. Construct matrix A (2n x 9)
        // We write the equations Ah = 0.
        // For each pair:
        // -u_i*h0 - v_i*h1 - 1*h2 + 0*h3 + 0*h4 + 0*h5 + u_i*x_i*h6 + v_i*x_i*h7 + x_i*h8 = 0
        //  0*h0 + 0*h1 + 0*h2 - u_i*h3 - v_i*h4 - 1*h5 + u_i*y_i*h6 + v_i*y_i*h7 + y_i*h8 = 0

        const A: number[][] = [];
        const B: number[] = [];

        for (let i = 0; i < n; i++) {
            const u = srcNorm[i].x;
            const v = srcNorm[i].y;
            const x = dstNorm[i].x;
            const y = dstNorm[i].y;

            // Row 1: u*h0 + v*h1 + 1*h2 - u*x*h6 - v*x*h7 = x
            A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
            B.push(x);

            // Row 2: u*h3 + v*h4 + 1*h5 - u*y*h6 - v*y*h7 = y
            A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
            B.push(y);
        }

        // 3. Solve for normalized h using Gaussian Elimination with Normal Equations
        // This is equivalent to Least Squares for N >= 4.
        const hNormArr = this.solveGaussian(A, B);
        if (!hNormArr) return null;
        const hNorm = [...hNormArr, 1];

        // 4. Denormalize: H = Tdst^-1 * hNorm * Tsrc
        // Let's implement the matrix multiplication directly for rows:
        return this.denormalize(hNorm, Tsrc, Tdst);
    }

    private static normalizePoints(pts: Point[]): { pts: Point[]; T: number[] } {
        const n = pts.length;
        let meanX = 0, meanY = 0;
        for (const p of pts) {
            meanX += p.x;
            meanY += p.y;
        }
        meanX /= n;
        meanY /= n;

        let meanDist = 0;
        for (const p of pts) {
            meanDist += Math.sqrt((p.x - meanX) ** 2 + (p.y - meanY) ** 2);
        }
        const scale = (Math.sqrt(2) * n) / meanDist;

        const T = [
            scale, 0, -scale * meanX,
            0, scale, -scale * meanY,
            0, 0, 1
        ];

        const normalized = pts.map(p => ({
            x: scale * (p.x - meanX),
            y: scale * (p.y - meanY)
        }));

        return { pts: normalized, T };
    }

    private static denormalize(h: number[], Ts: number[], Td: number[]): number[] {
        // H = Td^-1 * h * Ts
        // Td = [s 0 -s*mx; 0 s -s*my; 0 0 1]
        // Td^-1 = [1/s 0 mx; 0 1/s my; 0 0 1]

        const s = Td[0];
        const mx = -Td[2] / s;
        const my = -Td[5] / s;

        const invTd = [
            1 / s, 0, mx,
            0, 1 / s, my,
            0, 0, 1
        ];

        // R = invTd * h
        const r = new Array(9);
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                let sum = 0;
                for (let k = 0; k < 3; k++) sum += invTd[i * 3 + k] * h[k * 3 + j];
                r[i * 3 + j] = sum;
            }
        }

        // Final = R * Ts
        const res = new Array(9);
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                let sum = 0;
                for (let k = 0; k < 3; k++) sum += r[i * 3 + k] * Ts[k * 3 + j];
                res[i * 3 + j] = sum;
            }
        }
        return res;
    }

    private static solveGaussian(A: number[][], B: number[]): number[] | null {
        const n = A.length;
        const m = A[0].length; // 8

        if (n > m) {
            // Normal Equations: (At * A) x = At * B
            const AtA = new Array(m).fill(0).map(() => new Array(m).fill(0));
            const AtB = new Array(m).fill(0);

            for (let i = 0; i < m; i++) {
                for (let j = 0; j < m; j++) {
                    let sum = 0;
                    for (let k = 0; k < n; k++) sum += A[k][i] * A[k][j];
                    AtA[i][j] = sum;
                }
                let sumB = 0;
                for (let k = 0; k < n; k++) sumB += A[k][i] * B[k];
                AtB[i] = sumB;
            }
            return this.solveGaussian(AtA, AtB);
        }

        const M: number[][] = A.map((row, i) => [...row, B[i]]);
        for (let col = 0; col < m; col++) {
            let pivotRow = col;
            let maxVal = Math.abs(M[col][col]);
            for (let row = col + 1; row < n; row++) {
                if (Math.abs(M[row][col]) > maxVal) {
                    maxVal = Math.abs(M[row][col]);
                    pivotRow = row;
                }
            }
            if (maxVal < 1e-12) return null;
            [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
            const pivot = M[col][col];
            for (let j = col; j <= m; j++) M[col][j] /= pivot;
            for (let row = 0; row < n; row++) {
                if (row !== col) {
                    const factor = M[row][col];
                    for (let j = col; j <= m; j++) M[row][j] -= factor * M[col][j];
                }
            }
        }
        return M.map(row => row[m]);
    }

    private static getRandomIndices(max: number, count: number): number[] {
        const indices = new Set<number>();
        while (indices.size < Math.min(count, max)) {
            indices.add(Math.floor(Math.random() * max));
        }
        return Array.from(indices);
    }
}
