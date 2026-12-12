// Shows a code block's language in its top bar: the block's title becomes its language when it
// has no title of its own. Blocks without a language (or plain text) get no label.
const UNLABELED = new Set(["", "text", "txt", "plaintext", "ansi"]);

export function languageTitle() {
  return {
    name: "language-title",
    hooks: {
      // Runs after the frames plugin's own preprocessCode, so a file-name title still wins.
      preprocessCode: ({ codeBlock }) => {
        if (codeBlock.props.title === undefined && !UNLABELED.has(codeBlock.language)) {
          codeBlock.props.title = codeBlock.language;
        }
      },
    },
  };
}
