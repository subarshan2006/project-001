import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';

let configured = false;

export function ensureMonacoConfigured(): void {
  if (configured) return;
  configured = true;

  loader.config({ monaco });

  monaco.languages.registerCompletionItemProvider('java', {
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };

      const suggestions: monaco.languages.CompletionItem[] = [
        {
          label: 'psvm',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: 'public static void main(String[] args) {\n\t$0\n}',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Java main method',
          range,
        },
        {
          label: 'sout',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: 'System.out.println($0);',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Print line to stdout',
          range,
        },
        {
          label: 'fori',
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t$0\n}',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: 'Indexed for loop',
          range,
        },
        {
          label: 'Scanner',
          kind: monaco.languages.CompletionItemKind.Class,
          insertText: 'Scanner sc = new Scanner(System.in);',
          documentation: 'Standard input Scanner',
          range,
        },
      ];

      return { suggestions };
    },
  });
}
