// Shows a reply from Clark with its **bold** and *italic* words and bullet lists. The AI writes in
// Markdown; this reads the little of it Clark is told to use and builds the page from
// it, never inserting the reply as HTML, so a reply cannot add anything else to the app.

import type { ReactNode } from 'react'

type Block =
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'numbers'; items: string[] }

const BULLET = /^\s*[-*•]\s+/
const NUMBER = /^\s*\d+[.)]\s+/
const HEADING = /^\s*#+\s+/

function replyBlocks(reply: string): Block[] {
  const blocks: Block[] = []
  for (const line of reply.split('\n')) {
    if (!line.trim()) continue
    const last = blocks[blocks.length - 1]
    if (BULLET.test(line)) {
      const item = line.replace(BULLET, '')
      if (last?.kind === 'bullets') last.items.push(item)
      else blocks.push({ kind: 'bullets', items: [item] })
    } else if (NUMBER.test(line)) {
      const item = line.replace(NUMBER, '')
      if (last?.kind === 'numbers') last.items.push(item)
      else blocks.push({ kind: 'numbers', items: [item] })
    } else {
      // A heading, though Clark is told not to use them, shows as a bold line.
      const text = HEADING.test(line) ? `**${line.replace(HEADING, '').trim()}**` : line.trim()
      blocks.push({ kind: 'paragraph', text })
    }
  }
  return blocks
}

// **bold** or *italic*; an italic needs a non-space just inside each star, so "3 * 8" stays.
const EMPHASIS = /\*\*(.+?)\*\*|\*(?=\S)(.+?)(?<=\S)\*/g

/** Text with its **bold** parts in <strong> and *italic* parts in <em>. */
function withEmphasis(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(EMPHASIS)) {
    parts.push(text.slice(last, match.index))
    parts.push(
      match[1] !== undefined ? (
        <strong key={match.index}>{match[1]}</strong>
      ) : (
        <em key={match.index}>{match[2]}</em>
      ),
    )
    last = match.index + match[0].length
  }
  parts.push(text.slice(last))
  return parts
}

export function ClarkReplyText({ reply }: { reply: string }) {
  return (
    <>
      {replyBlocks(reply).map((block, index) => {
        if (block.kind === 'paragraph') return <p key={index}>{withEmphasis(block.text)}</p>
        const items = block.items.map((item, itemIndex) => (
          <li key={itemIndex}>{withEmphasis(item)}</li>
        ))
        return block.kind === 'bullets' ? (
          <ul key={index}>{items}</ul>
        ) : (
          <ol key={index}>{items}</ol>
        )
      })}
    </>
  )
}
