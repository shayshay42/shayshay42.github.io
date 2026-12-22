import { maxSeconds as seconds, sampleRate, wav } from './wav.js';

async function decode(blob) {
  // Decode in the recording browser so the other player needs no matching codec.
  const context = new OfflineAudioContext(1, 1, sampleRate);
  const audio = await context.decodeAudioData(await blob.arrayBuffer());
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  const frames = Math.min(audio.length, sampleRate * seconds);
  const pcm = new Uint8Array(frames * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < frames; i++) {
    let sample = 0;
    for (const channel of channels) sample += channel[i];
    const value = Math.round(32768 * sample / channels.length);
    view.setInt16(2 * i, Math.max(-32768, Math.min(32767, value)), true);
  }
  return { pcm, duration: audio.duration };
}

function base64(bytes) {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(raw);
}

export function soundEditor(root, onChange) {
  const controls = document.createElement('div');
  const record = document.createElement('button');
  const clock = document.createElement('span');
  const upload = document.createElement('button');
  const file = document.createElement('input');
  const preview = document.createElement('audio');
  const error = document.createElement('p');
  controls.className = 'sound-controls';
  record.id = 'sound-record';
  clock.id = 'sound-time';
  clock.setAttribute('role', 'timer');
  upload.id = 'sound-upload';
  record.type = upload.type = 'button';
  upload.textContent = 'Use a file';
  file.id = 'sound-file';
  file.type = 'file';
  file.accept = 'audio/*';
  file.hidden = true;
  preview.id = 'sound-preview';
  preview.setAttribute('aria-label', 'Preview your sound');
  preview.controls = true;
  preview.hidden = true;
  error.id = 'sound-error';
  error.setAttribute('role', 'alert');
  controls.append(record, clock, upload);
  root.append(controls, preview, file, error);

  let phase;
  let take = 0;
  let recorder;
  let timer;
  let result = null;

  function updateClock(elapsed) {
    clock.textContent = elapsed.toFixed(1) + ' / ' + seconds + ' s';
  }

  function show(next, elapsed = 0) {
    phase = next;
    const label = { idle: 'Record', requesting: 'Cancel', recording: 'Stop', preparing: 'Preparing…', ready: 'Retake' }[phase];
    record.textContent = label;
    record.setAttribute('aria-label', phase === 'idle' ? 'Record sound' : label);
    record.dataset.phase = phase;
    record.disabled = phase === 'preparing';
    upload.hidden = phase !== 'idle';
    if (phase !== 'preparing') updateClock(elapsed);
    if (phase !== 'idle') error.textContent = '';
  }
  show('idle');

  function stopCapture() {
    clearInterval(timer);
    if (!recorder) return;
    if (recorder.state !== 'inactive') recorder.stop();
    recorder.stream.getTracks().forEach(track => track.stop());
    recorder = null;
  }

  function reset(message = '', dispose = false) {
    take++; // Ignore previous permission requests, recorder events and decodes.
    stopCapture();
    if (preview.hasAttribute('src')) {
      preview.pause();
      URL.revokeObjectURL(preview.src);
      preview.removeAttribute('src');
      preview.load();
      preview.hidden = true;
    }
    result = null;
    if (dispose) {
      phase = 'disposed';
      root.replaceChildren();
      return;
    }
    show('idle');
    error.textContent = message;
    onChange();
  }

  async function prepare(blob, id, fromFile = false) {
    show('preparing');
    try {
      const { pcm, duration } = await decode(blob);
      if (id !== take) return;
      if (duration < 0.25) return reset('That was too quick. Try a longer sound.');
      if (fromFile && duration > seconds) return reset('Choose a clip of ' + seconds + ' seconds or less.');
      preview.src = URL.createObjectURL(new Blob([wav(pcm)], { type: 'audio/wav' }));
      preview.hidden = false;
      result = { sound: base64(pcm) };
      show('ready', Math.min(seconds, duration));
      onChange();
    } catch {
      if (id === take) reset('Couldn’t read that sound. Try recording again or choose another file.');
    }
  }

  function stop() {
    show('preparing');
    stopCapture();
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      return reset('This browser can’t record. Choose a short audio file instead.');
    }
    const id = ++take;
    show('requesting');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
      if (id !== take || document.hidden) {
        stream.getTracks().forEach(track => track.stop());
        if (id === take) reset();
        return;
      }
      const parts = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = event => parts.push(event.data);
      recorder.onerror = () => {
        if (id === take) reset('Recording stopped unexpectedly. Please try again.');
      };
      recorder.onstop = () => {
        if (id !== take) return;
        stopCapture();
        prepare(new Blob(parts), id);
      };
      recorder.start();
      show('recording');
      const startTime = performance.now();
      timer = setInterval(() => {
        const elapsed = (performance.now() - startTime) / 1000;
        if (elapsed >= seconds) stop();
        else updateClock(elapsed);
      }, 100);
    } catch (reason) {
      stream?.getTracks().forEach(track => track.stop());
      if (id === take) reset(reason.name === 'NotAllowedError'
        ? 'Allow microphone access in your browser or choose an audio file.'
        : 'Couldn’t open the microphone. Try again or choose an audio file.');
    }
  }

  record.addEventListener('click', () => {
    if (phase === 'idle') start();
    else if (phase === 'recording') stop();
    else if (phase === 'requesting' || phase === 'ready') reset();
  });
  upload.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const clip = file.files[0];
    file.value = '';
    if (!clip || phase !== 'idle') return;
    if (clip.size > 4 * 1024 * 1024) return reset('Choose an audio file under 4 MB.');
    prepare(clip, ++take, true);
  });

  return {
    value: () => result,
    dirty: () => phase !== 'idle' && phase !== 'disposed',
    pause() {
      preview.pause();
      if (phase === 'recording') stop();
      else if (phase === 'requesting') reset();
    },
    destroy: () => reset('', true)
  };
}
