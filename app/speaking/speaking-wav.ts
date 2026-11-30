import { SPEAKING_ASR_MAX_SECONDS, SPEAKING_ASR_SAMPLE_RATE } from "@/lib/speaking-tasks";

export async function encodeSpeakingWav(clip: Blob) {
  const rate = SPEAKING_ASR_SAMPLE_RATE;
  // Decoding on an offline context resamples without opening an audio output on mobile.
  let decoded: AudioBuffer;
  try {
    const decoder = new OfflineAudioContext(1, 1, rate);
    decoded = await decoder.decodeAudioData(await clip.arrayBuffer());
  } catch {
    throw new Error("没能读取这段录音，可以重新录制或换一份音频。");
  }
  if (!decoded.length) throw new Error("没能读取这段录音，可以重新录制或换一份音频。");
  if (decoded.duration > SPEAKING_ASR_MAX_SECONDS) throw new Error("AI 批改支持最长 2 分钟的录音，请上传一段较短的音频。");

  const wav = new ArrayBuffer(44 + decoded.length * 2);
  const data = new DataView(wav);
  data.setUint32(0, 0x52494646);
  data.setUint32(4, wav.byteLength - 8, true);
  data.setUint32(8, 0x57415645);
  data.setUint32(12, 0x666d7420);
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  data.setUint32(36, 0x64617461);
  data.setUint32(40, wav.byteLength - 44, true);

  const left = decoded.getChannelData(0);
  const right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : left;
  for (let index = 0; index < decoded.length; index++) {
    const sample = Math.max(-1, Math.min(1, (left[index] + right[index]) / 2));
    data.setInt16(44 + index * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
  }
  return new Blob([wav], { type: "audio/wav" });
}
