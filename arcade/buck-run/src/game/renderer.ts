/**
 * Renderer capability probing.
 *
 * Phaser's AUTO mode correctly prefers hardware WebGL, but a browser can expose
 * WebGL through a software rasterizer (for example SwiftShader in headless or
 * GPU-blocklisted Chromium). For this sprite-based game the Canvas renderer is
 * much faster than software WebGL while preserving the same procedural art.
 */
export function isSoftwareWebGLRendererName(rendererName: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(rendererName);
}

/** Returns true when WebGL is unavailable or known to be software-rendered. */
export function shouldPreferCanvasRenderer(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl = (probe.getContext('webgl') ?? probe.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return true;
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debugInfo
      ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    return isSoftwareWebGLRendererName(String(renderer ?? ''));
  } catch {
    // If capability probing itself is blocked, choose the conservative renderer.
    return true;
  }
}
