/** Plain text with line breaks kept and http(s) URLs turned into links. React escapes the rest. */
export function LinkedText({ text }: { text: string }) {
  return text.split(/\n{2,}/).map((para, i) => (
    <p key={i}>
      {para.split("\n").map((line, j) => (
        <span key={j}>
          {j > 0 && <br />}
          {line.split(/(https?:\/\/[^\s<>"]+)/g).map((part, k) =>
            k % 2 === 1 ? (
              <a key={k} href={part} target="_blank" rel="noreferrer nofollow">
                {part}
              </a>
            ) : (
              part
            ),
          )}
        </span>
      ))}
    </p>
  ));
}
