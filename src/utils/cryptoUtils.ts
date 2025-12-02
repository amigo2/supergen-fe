import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';

/**
 * Cross-platform crypto utilities for PKCE generation
 * Works on web (using window.crypto) and native (using expo-crypto)
 */

/**
 * Get random values - works on both web and native
 */
export function getRandomValues(array: Uint8Array): Uint8Array {
  if (Platform.OS === 'web') {
    // Use browser's crypto API
    if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
      return window.crypto.getRandomValues(array);
    }
    // Fallback for older browsers
    throw new Error('crypto.getRandomValues is not available');
  } else {
    // Use expo-crypto for native platforms
    // expo-crypto doesn't have getRandomValues, so we'll generate random bytes
    const randomBytes = Crypto.getRandomBytes(array.length);
    array.set(randomBytes);
    return array;
  }
}

/**
 * Generate SHA-256 hash - works on both web and native
 */
export async function digestSHA256(data: Uint8Array | string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') {
    // Use browser's crypto API
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
      const dataArray = typeof data === 'string' 
        ? new TextEncoder().encode(data) 
        : data;
      return await window.crypto.subtle.digest('SHA-256', dataArray);
    }
    throw new Error('crypto.subtle.digest is not available');
  } else {
    // Use expo-crypto for native platforms
    let dataString: string;
    if (typeof data === 'string') {
      dataString = data;
    } else {
      // Convert Uint8Array to string (base64 or hex)
      // For PKCE, we need the raw bytes as a string
      dataString = Array.from(data)
        .map(b => String.fromCharCode(b))
        .join('');
    }
    const hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      dataString,
      { encoding: Crypto.CryptoEncoding.BASE64 }
    );
    // Convert base64 string to ArrayBuffer
    const binaryString = atob(hash);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }
}

/**
 * Base64 URL encode (RFC 4648 §5)
 */
export function base64UrlEncode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Generate a random string for PKCE code verifier
 */
export function generateRandomString(length: number): string {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  let result = '';
  const values = new Uint8Array(length);
  getRandomValues(values);
  for (let i = 0; i < length; i++) {
    result += charset[values[i] % charset.length];
  }
  return result;
}

/**
 * Generate PKCE code challenge from verifier
 */
export async function generateCodeChallenge(verifier: string): Promise<string> {
  if (Platform.OS === 'web') {
    // Use browser's crypto API
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(verifier);
      const hash = await window.crypto.subtle.digest('SHA-256', data);
      return base64UrlEncode(hash);
    }
    throw new Error('crypto.subtle.digest is not available');
  } else {
    // Use expo-crypto for native platforms
    // expo-crypto's digestStringAsync returns base64, we need to convert to base64url
    const hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      verifier,
      { encoding: Crypto.CryptoEncoding.BASE64 }
    );
    // Convert base64 to base64url (replace + with -, / with _, remove =)
    return hash.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  }
}

