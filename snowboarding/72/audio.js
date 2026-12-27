// OfflineAudioContext requests the game's exact sample rate. No secondary
// playback path: these PCM channels go straight to the original game mixer.
const contexts = new Map();
export async function decodeGroup({decodeOpus, buffer, rate, channels, samples, id}) {
  const signal = new Int32Array(buffer,0,1);
  try {
    if (!contexts.has(rate)) contexts.set(rate,new OfflineAudioContext(1,1,rate));
    const clip = await contexts.get(rate).decodeAudioData(await decodeOpus.arrayBuffer());
    if (clip.numberOfChannels!==channels || Math.abs(clip.length-samples)>3)
      throw Error('Unexpected channel count or length: '+clip.numberOfChannels+' / '+clip.length);
    const dst = new Int16Array(buffer,4);
    for (let c=0;c<channels;c++) {
      const pcm=clip.getChannelData(c), base=c*samples;
      const n=Math.min(samples,pcm.length);
      for (let j=0;j<n;j++) dst[base+j]=Math.min(32767,Math.max(-32768,Math.round(pcm[j]*32768)));
    }
    Atomics.store(signal,0,1);
  } catch (e) {
    console.error('Audio group',id,e.message);
    Atomics.store(signal,0,-1);
  } finally {
    Atomics.notify(signal,0);
  }
}
