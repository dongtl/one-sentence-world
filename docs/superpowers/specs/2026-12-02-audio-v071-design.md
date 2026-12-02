# Audio experience v0.7.1

The user approved a quiet, mysterious sound direction: ambient music, interaction feedback, and sparse bilingual narration. They specifically require buttons to disable music and sound, and no paid or unclear audio assets. This document records that approved scope and the implementation choices below.

## Approach and sources

Use a small original score and synthesizer written for this project with Web Audio. Compose greenhouse, water, power, and relay variations from bounded room tags; generate effects from oscillators and filtered noise. This adds no recordings, samples, soundfonts, model weights, or runtime packages. Existing free downloadable music was considered but adds individual redistribution terms and cannot adapt as directly to generated rooms.

For narration, call only browser-exposed voices with `localService === true` matching the UI language. Do not download voices, export system speech recordings, call paid TTS, silently use remote voices, or claim ownership of a third-party voice. Device/browser terms still apply to the installed speech service. Where matching local speech is absent, keep the same original written caption and explain why speech is unavailable. This is device speech, not a consistent prerecorded actor across platforms.

References checked 2026-12-02: [localService](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService), [getVoices](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/getVoices), [Web Audio best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices). These describe browser behavior, not a universal copyright warranty. Document the actual sources and limits in NOTICE and both READMEs.

## Player behavior

- Initially silent until the player explicitly enables audio. An obvious activation button sits beside independent music, effects, and narration toggles. Each channel also has a volume slider; a mute-all action immediately disables all three. Controls show on/off text and `aria-pressed`, with matching Chinese/English labels.
- Initial channel preferences are enabled, with conservative volumes: music 0.20, effects 0.45, narration 0.85. Activation is session-only, preferences persist separately under `one-sentence-world/audio/1`. Loading or changing audio must never write the game save or its migration backup. Corrupt/blocked preference storage must not block the game.
- The settings fit 320px layouts. Keyboard focus on their sliders must not move the player. Changing language cancels old speech and updates labels/captions.
- The music varies with the actual room type. Actions receive quiet footsteps, water/power/device feedback, an unlock sound, and a completion sound. Rejected operations cannot sound successful. A click-to-walk path must not dump an entire burst of sounds at once.
- Confirming a real reset plays a short memory motif as the background fades, then the room returns; canceling a preview does not. Sparse narration covers enabling audio, the confirmed retained sentence, and room completion. Entering a generated room can speak the carried canonical fact. No voice is required to solve a puzzle.
- Disabling a channel takes effect immediately. Muting narration cancels both current and pending speech. Leaving the page/backgrounding stops music/effects and speech. Returning resumes only already-activated desired music, with errors handled. Repeated toggles never accumulate music loops; delayed resume/voice events cannot restart a muted or disposed session.
- Missing Web Audio or local voices degrade to text and remain playable. No new model/API request is needed for audio. No gameplay, generation, or save-format changes.

## Acceptance

Meaningful Node tests exercise real preference/state policy and engine-derived feedback, with browser speech/audio devices represented only at their external boundaries. A dedicated owned headless browser checks real Web Audio waveform output, unlock and mute behavior, preference persistence, captions/local-voice fallback, no audio network requests, save noninterference, and Chinese/English controls at 1440/390/320px. Existing tests/demo/browser verification stay green. A fresh reviewer checks the whole branch before integration. The main project `.env` remains untouched.
