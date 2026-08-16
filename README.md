# tree-sitter-i6puny

A Tree-sitter grammar for Inform 6, the classic interactive-fiction
programming language for the Infocom Z-machine and Glulx.

The grammar is named for the LANGUAGE. It parses Inform 6 and nothing
else: PunyInform, the Inform 6 standard library, and the DM4 library are
vocabulary on top of the language, and they live in the consuming
editor's queries, not in this parser. A plain Inform 6 integration can
use this grammar untouched.

It is built for highlighting rather than for a full structural parse.
Declaration heads are structural, so their names can be coloured and
outlined:

- `Object` / `Class` / `Nearby`, with the arrow tree, printed name and parent
- `Constant` / `Global` / `Attribute` / `Property` / `Default` / `Stub` / `Fake_action`
- `Array`, with its storage class
- `Verb` / `Extend`, with grammar lines and the action after `->`
- `Include` / `Replace` / `Import` / `Link`
- conditional compilation, with or without the leading `#`
- routine heads, `[ Name local1 local2;`, distinguishing a routine's name
  from an embedded routine's locals by position rather than by indentation
- `print` and `print_ret`, so print rules such as `(the)` and a custom
  `(OnOff)` are recognised where they occur instead of from a word list

Everything else is a plain identifier, operator, or punctuation token for
the editor's queries to classify. This shape does not error on
half-written source, and adding a library word to an editor integration
is one query line rather than a parser rebuild.

## Verification

The grammar produces zero ERROR and zero MISSING nodes across the entire
PunyInform repository: 85 files, 73 `.inf` and 12 `.h`, comprising the
library (`puny.h`, `parser.h`, `grammar.h`, `messages.h`, `globals.h`,
`scope.h` and every `ext_*.h`), the how-to examples, the test suite, and
the shipped games. The check is mechanical and is the grammar's
done-test.

## Consumers

The Zed extension is [Inform 6 x
PunyInform](https://github.com/ByteProject/zed-i6puny). The grammar is
open to any editor that speaks Tree-sitter.

## Building

```
npx tree-sitter-cli@latest generate
```

The generated `src/parser.c` is committed, because Zed compiles the
parser itself from a pinned commit of this repository.

## Licence

MIT. See LICENSE.
