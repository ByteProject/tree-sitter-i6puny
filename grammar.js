// grammar.js
// A Tree-sitter grammar for Inform 6, the interactive-fiction language.
// Copyright (c) 2026, Stefan Vogt.
// https://github.com/ByteProject/tree-sitter-i6puny
//
// Built for HIGHLIGHTING, not for a full structural parse. Inform 6 is a
// language where a highlighter does not need to understand expressions, and
// trying to makes the parser error on half-typed source. So: declaration
// heads are structural rules, which gives their names a field to colour and
// to outline, and everything else is a plain identifier for the consuming
// editor's queries to classify with #any-of? sets. Adding a library word is
// then one query line, not a parser rebuild.
//
// The grammar is named for the LANGUAGE. PunyInform is vocabulary on top of
// Inform 6 and lives entirely in the queries, so a plain Inform 6 editor
// integration can use this parser untouched.

/* eslint-disable arrow-parens */

// Inform 6 DIRECTIVES are case-insensitive, and real sources use the freedom:
// PunyInform's own library writes Endif, endif, and EndIf; Ifdef, ifdef, and
// IfDef; Ifndef and IfnDef. Statement keywords (if, print, objectloop) and the
// object section words (with, has, class, private) are lower case only.
//
// These are regex tokens rather than string literals, so tree-sitter's keyword
// extraction does not apply and plain longest-match governs the lexer. That is
// what we want: "objectloop", "ObjectCapacity", "OBJECT_SCORE", "verb_word",
// and "statusline_height" all lex as identifiers because the identifier rule
// matches further than the directive token does.
function ci(word) {
  return new RegExp(
    word
      .split('')
      .map(c => (/[a-zA-Z]/.test(c) ? `[${c.toLowerCase()}${c.toUpperCase()}]` : c))
      .join(''),
  );
}

function ciChoice(...words) {
  return choice(...words.map(ci));
}

module.exports = grammar({
  name: 'i6puny',

  extras: $ => [/[ \t\r\n]/, $.switch_comment, $.comment],

  word: $ => $.identifier,

  conflicts: $ => [
    // `name [` is an embedded routine in a property (the identifier is a
    // local); a bare `[` after `;` or `]` is a named routine. See the
    // property_routine rule.
    [$._item, $.property_routine],
    // `<Take noun>` is an action; `a < b` is a comparison. Only the closing
    // angle decides, so let the GLR parser carry both and keep the one that
    // reaches a `>`. prec.dynamic on the action branch settles genuine ties.
    [$.action_form, $.operator],
    // `print (the) obj` is a print rule; `print (a + b)` and `f(self, 303)`
    // are parenthesised expressions that happen to open the same way. Only
    // what follows the identifier tells them apart, so both readings are
    // carried and the one that reaches a closing paren survives.
    [$.print_rule, $.punctuation],
  ],

  rules: {
    source_file: $ => repeat($._item),

    _item: $ => choice(
      $.routine,
      $.property_routine,
      $.object_declaration,
      $.section,
      $.array_declaration,
      $.value_declaration,
      $.verb_declaration,
      $.include_directive,
      $.conditional,
      $.directive,
      $.print_statement,
      $.action_form,
      $.action_constant,
      $.assembly,
      $.string,
      $.dict_word,
      $.number,
      $.identifier,
      $.operator,
      $.punctuation,
      $.semicolon,
    ),

    // ---- routines ---------------------------------------------------------

    // [ Name local1 local2;
    //
    // The HEAD only. Nothing structural is gained by spanning the body, and
    // requiring a matching ] would break on correct Inform 6, because
    // conditional compilation routinely opens a routine twice and closes it
    // once:
    //
    //   #Iftrue #version_number < 4;
    //   [ QuoteBox a b c;
    //   #Ifnot;
    //   [ QuoteBox a b;
    //   #Endif;
    //       ...body...
    //   ];
    //
    // Both heads are real and both want their locals coloured. So the body is
    // just the item stream that follows, and ] is ordinary punctuation.
    routine: $ => seq(
      '[',
      optional(seq(
        field('name', $.identifier),
        repeat(field('local', $.identifier)),
      )),
      $.semicolon,
    ),

    // with daemon [ i; ... ], parse_name [ _adj; ... ]
    //
    // An embedded routine is anonymous, so every identifier in its head is a
    // LOCAL, not a name. Position decides: a top-level routine's [ follows ;
    // or ], an embedded one's [ follows the property name. Binding the
    // property name into the rule lets the LR parser resolve that from
    // context instead of guessing from indentation (which is what the VS Code
    // grammar does, and it is wrong for every embedded routine that sits on
    // its own indented line).
    property_routine: $ => seq(
      field('property', $.identifier),
      $.embedded_routine,
    ),

    embedded_routine: $ => seq(
      '[',
      repeat(field('local', $.identifier)),
      $.semicolon,
    ),

    // ---- declaration heads ------------------------------------------------

    // Object -> -> lamp "brass lamp" hallway
    // Class  Treasure
    // and the `class Foo` section inside an object body, which is the same
    // shape and reads the same way.
    object_declaration: $ => prec.right(seq(
      field('keyword', $.object_keyword),
      optional(field('arrows', $.arrows)),
      // Written as a choice rather than three optionals, because
      // `Object hallway` on its own would otherwise be ambiguous: the lone
      // identifier could fill either the name slot or the parent slot.
      // An object may also be anonymous and carry only a printed name.
      optional(choice(
        seq(
          field('name', $.identifier),
          optional(field('printed_name', $.string)),
          optional(field('parent', $.identifier)),
        ),
        seq(
          field('printed_name', $.string),
          optional(field('parent', $.identifier)),
        ),
      )),
    )),

    arrows: $ => prec.right(repeat1('->')),

    // The object body section words. They have to be real tokens rather than
    // identifiers, or the object head swallows them: in
    //   Class Treasure
    //     with before [; ... ];
    // the parent slot would otherwise match `with`. These are lower case in
    // Inform 6, unlike the directives.
    section: $ => choice('with', 'has', 'hasnt', 'private'),

    // Array buffer -> 100; Array table --> 3; Array x static string 20;
    array_declaration: $ => prec.right(seq(
      field('keyword', $.array_keyword),
      optional(field('name', $.identifier)),
      optional(field('modifier', $.modifier)),
      optional(field('storage', $.storage)),
    )),

    // Constant MAX_SCORE = 50; Global score; Attribute reactive;
    // Property additive before; Default MAX_CARRIED 100; Stub Foo 2;
    // Fake_action Going;
    //
    // `default:` inside a switch matches the keyword and stops there, since a
    // colon is not a name, so it colours as a keyword and outlines as nothing.
    value_declaration: $ => prec.right(seq(
      field('keyword', $.value_keyword),
      optional(field('modifier', $.modifier)),
      optional(field('name', $.identifier)),
    )),

    // Verb 'take' 'get' * noun -> Take * 'off' held -> Disrobe;
    // Extend 'look' first * -> LookUnder;
    //
    // Grammar lines live inside the declaration, so the leading * can never be
    // confused with multiplication anywhere else in the language.
    // The terminating semicolon is part of the rule, and it has to be. Without
    // it, `* noun noun -> Take` has two complete valid parses: one where the
    // declaration holds the whole grammar line, and one where it stops after
    // the first token and the rest becomes loose top-level items. Both parse
    // without error, so no amount of precedence picks the right one; requiring
    // the semicolon simply removes the short reading from the language.
    //
    // A conditional is allowed in the head so that a Verb block interrupted by
    // #Ifdef degrades to a shorter declaration instead of an error node. No
    // Verb or Extend block in the PunyInform corpus does this (0 of 191), but
    // other games do.
    verb_declaration: $ => prec.right(seq(
      field('keyword', $.verb_keyword),
      repeat(choice(
        field('modifier', $.modifier),
        $.dict_word,
        $.identifier,
        $.operator,
        $.conditional,
      )),
      repeat($.grammar_line),
      $.semicolon,
    )),

    // Inside a Verb or Extend, a leading * always opens a grammar line; it is
    // never multiplication.
    //
    // The precedence sits on the repetition itself, not on the enclosing seq.
    // repeat() compiles to its own hidden helper rule, and a prec on the outer
    // sequence does not reach inside it, so the token run would end after one
    // item: `* 'off' held -> Disrobe` parsed as just `* 'off'` and dropped the
    // rest of the line out of the declaration.
    grammar_line: $ => prec.right(1, seq(
      '*',
      optional($._grammar_tokens),
      optional(seq(
        '->',
        field('action', $.identifier),
        optional(field('modifier', $.modifier)),
      )),
    )),

    _grammar_tokens: $ => prec.right(1, repeat1($._grammar_token)),

    _grammar_token: $ => choice(
      $.dict_word,
      $.identifier,
      $.number,
      '=',
      '/',
    ),

    // Include "puny.h"; Replace DrawStatusLine; Import Foo; Link "x";
    include_directive: $ => prec.right(seq(
      field('keyword', $.include_keyword),
      optional(field('target', choice($.string, $.identifier))),
    )),

    // #Ifdef DEBUG; ... #Ifnot; ... #Endif;
    //
    // The hash prefix is the in-routine form of a directive. It is a separate
    // token so it can carry the same colour as the keyword rather than reading
    // as an operator, and so that #version_number style system constants (hash
    // plus a plain identifier) keep working as two ordinary nodes.
    conditional: $ => prec.right(2, seq(
      optional('#'),
      field('keyword', $.conditional_keyword),
      optional(field('name', $.identifier)),
    )),

    // The keyword-only directives: everything after the keyword is generic.
    directive: $ => prec.right(2, seq(
      optional('#'),
      field('keyword', $.directive_keyword),
      optional(field('modifier', $.modifier)),
    )),

    // ---- statements -------------------------------------------------------

    // print (the) obj, " is here.^";
    //
    // Making the print statement structural is what lets a print RULE be
    // recognised by position rather than by a word list, so a custom rule such
    // as (OnOff) pump colours correctly, and a bare (a) in `if (a)` does not.
    // The statement runs to its semicolon, which is not one of its items.
    print_statement: $ => prec.right(seq(
      field('keyword', $.print_keyword),
      repeat($._print_item),
    )),

    _print_item: $ => choice(
      $.print_rule,
      $.action_form,
      $.action_constant,
      $.assembly,
      $.string,
      $.dict_word,
      $.number,
      $.identifier,
      $.operator,
      $.punctuation,
    ),

    print_rule: $ => prec.dynamic(1, seq(
      '(',
      field('name', $.identifier),
      ')',
    )),

    // <<Take noun>> and <Take noun>
    //
    // The single-angle form is restricted to bare identifiers and numbers,
    // which is what makes it safe: every comparison in the PunyInform corpus
    // that looks similar contains an operator that excludes it, for example
    // `< CS_FIRST_ID || p_id >` and `< p_parse_array ->`.
    action_form: $ => choice(
      seq('<<', repeat($._action_item), '>>'),
      prec.dynamic(1, seq(
        '<',
        field('action', $.identifier),
        repeat(choice($.identifier, $.number)),
        '>',
      )),
    ),

    _action_item: $ => choice(
      $.identifier,
      $.number,
      $.string,
      $.dict_word,
      $.operator,
      $.punctuation,
    ),

    // ---- named keyword nodes ----------------------------------------------
    //
    // The directive keywords are their own rules rather than inline tokens for
    // two reasons. A Tree-sitter query cannot match an anonymous REGEX token
    // with the `_` wildcard the way it can an anonymous string literal, so
    // `keyword: _ @keyword` compiles to an impossible pattern. And the queries
    // need to read the keyword's TEXT, to give `Attribute wet;` the attribute
    // colour on `wet` while `Constant MAX 5;` gets the constant colour on MAX.

    object_keyword: $ => ciChoice('Object', 'Class', 'Nearby'),

    array_keyword: $ => ci('Array'),

    value_keyword: $ => ciChoice(
      'Constant', 'Global', 'Attribute', 'Property', 'Default', 'Stub',
      'Fake_action', 'Lowstring',
    ),

    verb_keyword: $ => ciChoice('Verb', 'Extend'),

    include_keyword: $ => ciChoice('Include', 'Replace', 'Import', 'Link'),

    conditional_keyword: $ => ciChoice(
      'Ifdef', 'Ifndef', 'Iftrue', 'Iffalse', 'Ifnot', 'Ifv3', 'Ifv5',
      'Endif', 'Undef', 'End',
    ),

    directive_keyword: $ => ciChoice(
      'Abbreviate', 'Dictionary', 'Message', 'Origsource', 'Release',
      'Serial', 'Statusline', 'Switches', 'System_file', 'Trace',
      'Version', 'Zcharacter',
    ),

    print_keyword: $ => choice('print', 'print_ret'),

    // One node type for every declaration modifier. They all colour the same,
    // so splitting them per directive would only add node types.
    modifier: $ => ciChoice(
      'static', 'additive', 'long', 'meta', 'only', 'first', 'last',
      'replace', 'reverse', 'error', 'fatalerror', 'warning', 'score',
      'time',
    ),

    // The Array storage class. Kept apart from modifier because `table`,
    // `string` and `buffer` are storage here and nothing else.
    storage: $ => choice('->', '-->', ci('table'), ci('string'), ci('buffer')),

    // ---- tokens -----------------------------------------------------------

    // ##Take, the action constant. One token, so it never shreds into two
    // hashes and a name.
    action_constant: $ => token(/##[A-Za-z_][A-Za-z0-9_]*/),

    // @set_cursor 1 1;  @"S2:14" x y -> z;
    assembly: $ => token(choice(
      /@[a-z_][a-z_0-9]*/,
      /@"[SBR]*[0-9]:[0-9]+"/,
    )),

    // Multi-line, with the @ escapes, ~ for a quote and ^ for a newline.
    string: $ => seq(
      '"',
      repeat(choice(
        $.escape_sequence,
        $.print_variable,
        $._string_text,
      )),
      '"',
    ),

    // The lexical precedences here are load-bearing. `comment` is an extra, so
    // it is a candidate at every token boundary, including inside a string,
    // and it out-matches a short run of text: in "!~" the comment token would
    // swallow !~"; to end of line and the string would never close. Explicit
    // lexical precedence beats match length in Tree-sitter, so string content
    // outranks the comment, and the escapes outrank the content.

    // @00 to @31 print the contents of a string variable.
    print_variable: $ => token.immediate(prec(3, /@[0-9][0-9]/)),

    escape_sequence: $ => token.immediate(prec(3, choice(
      /@\{[0-9a-fA-F]{1,6}\}/,
      /@@[0-9]{1,3}/,
      /@[\^`:~/'][a-zA-Z]/,
      /@(cc|cC|oa|oA|ss|oe|OE|ae|AE|th|Th|et|Et|LL|!!|\?\?|<<|>>)/,
      /[~^\\]/,
    ))),

    _string_text: $ => token.immediate(prec(2, /[^"@~^\\]+|@/)),

    // 'brass' is a dictionary word; 'a' is the character code 97. The syntax
    // is identical and only context tells them apart: in `Verb 'x' 'examine'`
    // the single letter is a dictionary word (the standard abbreviation for
    // EXAMINE), while in `if (c == 'x')` it is a character code.
    //
    // So the parser does NOT try to decide. Every quoted form is a dict_word,
    // and highlights.scm separates them: a #match? on the node text gives
    // single-character forms the character-constant colour, and the grammar
    // line and verb captures that come later in the query file put them back
    // to dictionary-word colour where position settles the question.
    //
    // Deciding it in the lexer was tried and is actively harmful: a
    // single-character token wins on match length, which ends the enclosing
    // Verb declaration and takes its whole grammar table down with it.
    dict_word: $ => seq(
      "'",
      repeat(choice($.escape_sequence, $.plural_marker, $._dict_text)),
      "'",
    ),

    // 'oranges//p' marks a plural, 'x//' a single-letter word.
    plural_marker: $ => token.immediate(prec(3, /\/\/[a-z]?/)),

    _dict_text: $ => token.immediate(prec(2, /[^'/@]+|[/@]/)),

    // !% is the ICL switch comment that sets compiler options from source.
    switch_comment: $ => token(prec(1, seq('!%', /.*/))),

    comment: $ => token(seq('!', /.*/)),

    number: $ => token(choice(
      /\$\$[01]+/,
      /\$[0-9a-fA-F]+/,
      /\$[+-][0-9]+(\.[0-9]+)?([eE][+-][0-9]+)?/,
      /[0-9]+/,
    )),

    identifier: $ => /[A-Za-z_][A-Za-z0-9_]*/,

    operator: $ => choice(
      '-->', '->', '..&', '..#', '.&', '.#', '::',
      '++', '--', '~~', '&&', '||', '~=', '==', '>=', '<=',
      // ?label and ?~label are the assembly branch targets:
      //   @scan_table _w _an _count -> _i ?_MNL_match;
      '?~', '?',
      '>', '<', '+', '-', '*', '/', '%', '&', '|', '~', '=', '.', '#',
    ),

    // ] closes a routine, but the routine rule is head-only, so it is just a
    // bracket like any other.
    punctuation: $ => choice(',', ':', '(', ')', '{', '}', ']'),

    semicolon: $ => ';',
  },
});
