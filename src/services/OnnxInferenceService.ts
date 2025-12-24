import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import * as jpeg from 'jpeg-js';

// Conditional loading for native-only module
let InferenceSession: any = null;
let Tensor: any = null;

console.log(`ℹ️ [OnnxService] Runtime Platform: ${Platform.OS}`);

if (Platform.OS !== 'web') {
    try {
        console.log('🔄 [OnnxService] Attempting to require onnxruntime-react-native...');
        const onnx = require('onnxruntime-react-native');
        if (onnx) {
            console.log('✅ [OnnxService] Module required. Keys:', Object.keys(onnx));
            InferenceSession = onnx.InferenceSession;
            Tensor = onnx.Tensor;
            console.log('✅ [OnnxService] InferenceSession:', !!InferenceSession, 'Tensor:', !!Tensor);
        } else {
            console.warn('⚠️ [OnnxService] onnxruntime-react-native returned null/undefined');
        }
    } catch (e: any) {
        // Silencing 'install of null' which is a known native linking issue
        if (e?.message?.includes('install')) {
            console.warn('⚠️ [OnnxService] Native ONNX linking issue detected (install of null). On-device inference disabled.');
        } else {
            console.error('🔴 [OnnxService] Native ONNX load failed:', e);
        }
    }
}

// Model Asset URIs (resolved by expo-asset)
const SUPERPOINT_MODEL_ASSET = require('../../assets/models/superpoint.onnx');
const LIGHTGLUE_MODEL_ASSET = require('../../assets/models/superpoint_lightglue.onnx');

interface OnnxConfig {
    inputWidth: number;
    inputHeight: number;
    confidenceThreshold: number;
}

const DEFAULT_CONFIG: OnnxConfig = {
    inputWidth: 1024,
    inputHeight: 768,
    confidenceThreshold: 0.1,
};

export interface ExtractedFeatures {
    keypoints: Float32Array;
    descriptors: Float32Array;
    scores: Float32Array;
    dims: {
        kpts: number[];
        desc: number[];
    };
}

class OnnxInferenceService {
    private spSession: any = null;
    private lgSession: any = null;
    private isLoaded: boolean = false;

    public async loadModels(): Promise<void> {
        if (Platform.OS === 'web') {
            console.warn('⚠️ [OnnxService] On-device inference is not supported on Web');
            return;
        }

        try {
            console.log(`🔄 [OnnxService] loadModels called. Platform: ${Platform.OS}, InferenceSession available: ${!!InferenceSession}`);
            if (this.isLoaded) return;
            if (!InferenceSession) {
                console.error(`🔴 [OnnxService] Cannot load models: InferenceSession is ${typeof InferenceSession}. Platform: ${Platform.OS}`);
                throw new Error('ONNX InferenceSession not available');
            }

            console.log('🔄 [OnnxService] Loading models...');

            // 1. Resolve SuperPoint
            const spAsset = Asset.fromModule(SUPERPOINT_MODEL_ASSET);
            await spAsset.downloadAsync();
            if (!spAsset.localUri) throw new Error('Failed to download SuperPoint asset');

            // 2. Resolve LightGlue
            const lgAsset = Asset.fromModule(LIGHTGLUE_MODEL_ASSET);
            await lgAsset.downloadAsync();
            if (!lgAsset.localUri) throw new Error('Failed to download LightGlue asset');

            console.log('✅ [OnnxService] Model assets resolved');

            // 3. Create Sessions
            this.spSession = await InferenceSession.create(spAsset.localUri);
            console.log('✅ [OnnxService] SuperPoint loaded');

            this.lgSession = await InferenceSession.create(lgAsset.localUri);
            console.log('✅ [OnnxService] LightGlue loaded');

            this.isLoaded = true;
        } catch (error) {
            console.error('🔴 [OnnxService] Load Models Error:', error);
            throw error;
        }
    }

    /**
     * Defensive helper to ensure data is Float32Array and handle BigInts
     */
    private ensureFloat32(data: any, name: string): Float32Array {
        if (data instanceof Float32Array) {
            return new Float32Array(data); // Return a fresh copy to be safe with JSI proxies
        }

        console.log(`ℹ️ [OnnxService] Converting ${name} to Float32Array (Type: ${data?.constructor?.name})`);

        // Explicitly cast each element to Number to handle BigInts (Int64 outputs)
        const floatData = new Float32Array(data.length);
        for (let i = 0; i < data.length; i++) {
            floatData[i] = Number(data[i]);
        }
        return floatData;
    }

    /**
     * Extracts SuperPoint features from an image
     */
    public async extractFeatures(imageUri: string, config: OnnxConfig = DEFAULT_CONFIG): Promise<ExtractedFeatures> {
        if (!this.spSession) await this.loadModels();
        if (!this.spSession) throw new Error('SuperPoint session failed');

        // 1. Preprocess
        const manipResult = await ImageManipulator.manipulateAsync(
            imageUri,
            [{ resize: { width: config.inputWidth, height: config.inputHeight } }],
            { base64: true, format: ImageManipulator.SaveFormat.JPEG }
        );

        const tensor = await this.imageToFloat32Tensor(manipResult.base64!, manipResult.width, manipResult.height);

        // 2. Run SP
        const feeds: Record<string, any> = { [this.spSession.inputNames[0]]: tensor };
        const output = await this.spSession.run(feeds);

        // Core Fix: Convert outputs to Float32Array immediately to prevent BigInt issues downstream
        const keypointsRaw = output['keypoints'];
        const scoresRaw = output['scores'];
        const descriptorsRaw = output['descriptors'];

        return {
            keypoints: this.ensureFloat32(keypointsRaw.data, 'keypoints'),
            descriptors: this.ensureFloat32(descriptorsRaw.data, 'descriptors'),
            scores: this.ensureFloat32(scoresRaw.data, 'scores'),
            dims: {
                kpts: Array.from(keypointsRaw.dims),
                desc: Array.from(descriptorsRaw.dims)
            }
        };
    }

    /**
     * Matches two sets of features using LightGlue
     */
    public async matchFeatures(feat0: ExtractedFeatures, feat1: ExtractedFeatures): Promise<any> {
        if (!this.lgSession) await this.loadModels();
        if (!this.lgSession) throw new Error('LightGlue session failed');

        console.log('🔄 [OnnxService] Running LightGlue matching...');

        try {
            // Data is already guaranteed to be Float32Array by extractFeatures
            const feeds: Record<string, any> = {
                'kpts0': new Tensor('float32', feat0.keypoints, feat0.dims.kpts),
                'desc0': new Tensor('float32', feat0.descriptors, feat0.dims.desc),
                'kpts1': new Tensor('float32', feat1.keypoints, feat1.dims.kpts),
                'desc1': new Tensor('float32', feat1.descriptors, feat1.dims.desc)
            };

            const start = performance.now();
            const output = await this.lgSession.run(feeds);
            const end = performance.now();

            console.log(`✅ [OnnxService] Matching complete (${(end - start).toFixed(2)}ms)`);

            const matches0 = output['matches0'];
            const mscores0 = output['mscores0'];

            // Matches often come back as n (BigInt). We should count them carefully.
            const matchesData = matches0.data;
            let matchCount = 0;
            for (let i = 0; i < matchesData.length; i++) {
                if (Number(matchesData[i]) > -1) {
                    matchCount++;
                }
            }

            return {
                matches: matchesData, // Keep as-is, but use Number() when reading
                scores: mscores0.data,
                num_matches: matchCount
            };
        } catch (error) {
            console.error('🔴 [OnnxService] Match Run Error:', error);
            throw error;
        }
    }

    public async runInference(imageUri: string, config: OnnxConfig = DEFAULT_CONFIG): Promise<any> {
        const feats = await this.extractFeatures(imageUri, config);

        let numSlots = 0;
        if (feats.dims.kpts.length === 3) numSlots = feats.dims.kpts[1];
        else numSlots = feats.dims.kpts[0];

        const candidates = [];
        for (let i = 0; i < numSlots; i++) {
            const score = feats.scores[i];
            if (score >= config.confidenceThreshold) {
                const x = feats.keypoints[i * 2];
                const y = feats.keypoints[i * 2 + 1];
                candidates.push({ x, y, score, index: i });
            }
        }

        candidates.sort((a, b) => b.score - a.score);
        const bestPoints = candidates.slice(0, 50);

        const detectedInstruments = bestPoints.map(kp => {
            const normX = kp.x / config.inputWidth;
            const normY = kp.y / config.inputHeight;
            return {
                uuid: `kp-${kp.index}`,
                setting: { fitted: true },
                normalised_polygon: [
                    [normX - 0.005, normY - 0.005],
                    [normX + 0.005, normY - 0.005],
                    [normX + 0.005, normY + 0.005],
                    [normX - 0.005, normY + 0.005]
                ]
            };
        });

        return {
            detected_instruments: detectedInstruments,
            raw_inference_stats: {
                keypoints: candidates.length,
                model: 'SuperPoint (On-Device)',
                inference_time: 'N/A'
            }
        };
    }

    private async imageToFloat32Tensor(base64: string, width: number, height: number): Promise<any> {
        const buffer = decode(base64);
        const rawImageData = jpeg.decode(buffer, { useTArray: true });
        const float32Data = new Float32Array(width * height);
        const { data } = rawImageData;

        for (let i = 0; i < width * height; i++) {
            const offset = i * 4;
            const r = data[offset];
            const g = data[offset + 1];
            const b = data[offset + 2];
            const gray = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
            float32Data[i] = gray;
        }

        return new Tensor('float32', float32Data, [1, 1, height, width]);
    }
}

export const onnxService = new OnnxInferenceService();
