// Keep small or already efficient clips. No cropping, trimming or upscaling.
export function videoPlan(bytes, seconds, width, height) {
  if (![bytes, seconds, width, height].every(n => Number.isFinite(n) && n > 0) ||
      seconds > 60 || bytes < 3 * 1024 ** 2) return null;
  const scale = Math.min(1, 1920 / Math.max(width, height), 1080 / Math.min(width, height));
  const w = Math.round(width * scale / 2) * 2, h = Math.round(height * scale / 2) * 2;
  if (Math.min(w, h) < 2) return null;
  // Sparkle and fine metal detail need bits: about 5.8 Mbps at 1080p, never below 2.5 Mbps, and small enough that
  // the clip stays near 12 MB so it fits next to the photos in one 31 MB folder upload.
  const fit = Math.floor((12 * 1024 ** 2 * 8) / seconds) - 160000;
  const bitrate = Math.min(fit, 6000000, Math.max(2500000, Math.ceil(w * h * 2.8)));
  if (bitrate < 1200000) return null;
  if ((bitrate + 160000) * seconds / 8 > bytes * 0.8) return null;
  return { width:w, height:h, fit:"contain", codec:"avc", bitrate, forceTranscode:true };
}

export async function compactVideo(file, signal) {
  if (!file || file.size < 3 * 1024 ** 2 || !globalThis.VideoEncoder || !globalThis.VideoDecoder) return file;
  let input, conversion, timer;
  const cancel = () => conversion?.cancel().catch(() => {});
  try {
    const { Input, BlobSource, ALL_FORMATS, Output, BufferTarget, Mp4OutputFormat, Conversion } = await import("mediabunny");
    input = new Input({source:new BlobSource(file),formats:ALL_FORMATS});
    const track = await input.getPrimaryVideoTrack();
    if (!track || signal.aborted) return file;
    const video = videoPlan(file.size, await track.computeDuration(), await track.getDisplayWidth(), await track.getDisplayHeight());
    if (!video || signal.aborted) return file;
    const target = new BufferTarget();
    const output = new Output({target,format:new Mp4OutputFormat({fastStart:"in-memory"})});
    conversion = await Conversion.init({input,output,video,tracks:"primary",showWarnings:false});
    const audio = await input.getPrimaryAudioTrack();
    if (signal.aborted || !conversion.isValid || !conversion.utilizedTracks.includes(track) ||
        (audio && !conversion.utilizedTracks.includes(audio))) return file;
    signal.addEventListener("abort",cancel,{once:true});
    timer = setTimeout(cancel, 12000);
    await conversion.execute();
    const bytes = target.buffer;
    if (!bytes?.byteLength || bytes.byteLength >= file.size * 0.9 || signal.aborted) return file;
    return new File([bytes],file.name.replace(/\.[^.]+$/, "") + ".mp4",{type:"video/mp4"});
  } catch {
    return file;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort",cancel);
    input?.dispose();
  }
}
