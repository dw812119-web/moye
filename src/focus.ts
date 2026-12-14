import { EditorView, Decoration } from '@codemirror/view'
import { syntaxTree } from '@codemirror/language'

// Mark the whole paragraph (including soft breaks). Source mode keeps its own active line.
export const focusLines = EditorView.decorations.compute(['doc', 'selection'], (state) => {
  const range = state.selection.main
  const doc = state.doc
  let { from, to } = range
  if (range.empty) {
    const tree = syntaxTree(state)
    for (
      let node: ReturnType<typeof tree.resolveInner> | null = tree.resolveInner(from, 1);
      node;
      node = node.parent
    ) {
      if (['Paragraph', 'FencedCode', 'CodeBlock', 'Table', 'Task'].includes(node.name)) {
        from = node.from
        to = node.to
        break
      }
    }
  }
  const first = doc.lineAt(from).number,
    last = doc.lineAt(to).number
  // A large selection, such as Ctrl+A, should not allocate decorations for the entire document.
  if (last - first > 300) return Decoration.none
  const ranges = []
  for (let n = first; n <= last; n++) {
    const cls = n === first ? 'focus-range focus-start' : 'focus-range'
    ranges.push(Decoration.line({ class: cls }).range(doc.line(n).from))
  }
  return Decoration.set(ranges)
})
