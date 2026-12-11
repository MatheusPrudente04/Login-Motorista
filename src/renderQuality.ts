export type RenderQuality = "high" | "low";

export const isSoftwareGl = (() => {
  if (typeof document === "undefined") return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

export function chooseRenderQuality(): RenderQuality {
  if (typeof navigator === "undefined") return "low";
  const device = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const preference = new URLSearchParams(location.search).get("quality");
  if (preference === "high") return "high";
  if (preference === "low") return "low";
  const mobile =
    matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
  const limited =
    (device.hardwareConcurrency || 4) <= 4 ||
    (device.deviceMemory !== undefined && device.deviceMemory <= 4);
  const slowConnection =
    device.connection?.saveData || /(^|-)2g$/.test(device.connection?.effectiveType || "");
  return mobile || limited || slowConnection ? "low" : "high";
}

export const renderQuality: RenderQuality = chooseRenderQuality();
