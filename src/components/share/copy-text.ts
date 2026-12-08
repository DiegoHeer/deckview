export async function copyText(
  text: string,
  messages: { copied: string; prompt: string },
  notify: (message: string) => void,
): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    notify(messages.copied);
  } catch {
    // No clipboard API over plain http: let the owner copy it by hand.
    prompt(messages.prompt, text);
  }
}
