# tree-sitter-i6puny

A Tree-sitter grammar for Inform 6, the classic interactive-fiction
programming language for the Infocom Z-machine and Glulx.

The grammar aims to cover the language as thoroughly as the *Inform
Designer's Manual, 4th edition* (DM4) documents it: directives and their
case-insensitivity, object declarations with the arrow tree, routines and
their locals, `Verb` grammar tables, print rules, dictionary words and
their `//p` markers, string escapes, conditional compilation, and the
`@opcode` assembly layer for both the Z-machine and Glulx.

It is named for the LANGUAGE, and it parses the language only. Library
vocabulary is not the parser's business: the Inform 6 Standard Library
and PunyInform are sets of names on top of Inform 6, and they belong in
the consuming editor's queries, where adding one is a single line rather
than a parser rebuild. That split is deliberate, and it means a plain
Inform 6 integration can use this grammar untouched.

The editor integration built on it, [Inform 6 x
PunyInform](https://github.com/ByteProject/zed-i6puny) for Zed,
highlights the Inform 6 Standard Library and adds first-class support for
[PunyInform](https://github.com/johanberntsson/PunyInform), the minimal
Inform 6 library by Fredrik Ramsberg and Johan Berntsson aimed at 8-bit
machines.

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
