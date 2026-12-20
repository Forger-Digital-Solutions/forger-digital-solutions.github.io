/**
 * Renderer capability probing for Phaser 3 games.
 * Hardware WebGL is preferred on real GPUs, while software rasterizers
 * (SwiftShader, llvmpipe, softpipe, Microsoft Basic Render Driver) fall back
 * cleanly to Canvas2D for dramatically better frame pacing and restart latency.
 */

export function isSoftwareWebGLRendererName(rendererName: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(rendererName);
}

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
    return true;
  }
}
