import * as Speech from 'expo-speech';

/** Speaks a cue in Brazilian Portuguese. Never throws: a silent cue must not break a run. */
export function speak(text: string): void {
  try {
    Speech.speak(text, { language: 'pt-BR', rate: 1 });
  } catch (error) {
    console.warn('[speech] could not speak', error);
  }
}

export function stopSpeaking(): void {
  Speech.stop().catch(() => undefined);
}
