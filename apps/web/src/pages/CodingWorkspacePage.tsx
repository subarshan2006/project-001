import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { io } from 'socket.io-client';
import {
  Bot,
  Check,
  CircleDot,
  Eye,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Save,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  ExecutionRecordPublic,
  PartialRecoveryResult,
  ProblemDetailPublic,
  SubmissionPublic,
} from '@codelens/shared-types';
import { ExecutionTraceDocumentSchema, type ExecutionTraceDocument } from '@codelens/trace-schema';
import { VisualizationWorkspace3D } from '@/visualization/VisualizationWorkspace3D';
import { AiMentorDrawer } from '@/components/workspace/AiMentorDrawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { STARTER_EXERCISES } from '@/data/starterExercises';
import { ApiClientError, apiRequest } from '@/lib/api';
import { ensureMonacoConfigured } from '@/lib/monacoSetup';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';

ensureMonacoConfigured();

interface EditorSettings {
  fontSize: number;
  tabSize: number;
  wordWrap: 'on' | 'off';
  minimap: boolean;
}

interface CustomTestCase {
  id: string;
  name: string;
  stdin: string;
  expectedOutput: string;
}

interface WorkspaceDraftPayload {
  draft: {
    draftKey: string;
    problemId: string;
    language: 'java';
    code: string;
    stdin: string;
    customTestCases: CustomTestCase[];
    editorSettings: EditorSettings;
    updatedAt: string;
  };
}

const TERMINAL_STATUSES = new Set([
  'completed',
  'compile_error',
  'runtime_error',
  'timeout',
  'memory_limit',
  'output_limit',
  'input_timeout',
  'cancelled',
  'failed',
]);

export function CodingWorkspacePage() {
  const { accessToken } = useAuthStore();
  const theme = useThemeStore((s) => s.theme);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlProblemSlug = searchParams.get('problem');
  const urlContestId = searchParams.get('contestId');

  const [problemId, setProblemId] = useState('sandbox');
  const [activeProblem, setActiveProblem] = useState<ProblemDetailPublic | null>(null);
  const [predictedOutput, setPredictedOutput] = useState('');
  const [submissionResult, setSubmissionResult] = useState<SubmissionPublic | null>(null);
  const [pastSubmissions, setPastSubmissions] = useState<SubmissionPublic[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mentorOpen, setMentorOpen] = useState(false);
  const [code, setCode] = useState(STARTER_EXERCISES[0]!.starterCode);
  const [stdin, setStdin] = useState('5\n');
  const [customTestCases, setCustomTestCases] = useState<CustomTestCase[]>([
    { id: 'tc-1', name: 'Sample 1', stdin: '5\n', expectedOutput: 'Sum = 15' },
  ]);
  const [editorSettings, setEditorSettings] = useState<EditorSettings>({
    fontSize: 14,
    tabSize: 4,
    wordWrap: 'off',
    minimap: false,
  });

  const [loadingDraft, setLoadingDraft] = useState(true);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty' | 'error'>('saved');
  const [showSettings, setShowSettings] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [ioTab, setIoTab] = useState<'stdin' | 'tests' | 'output' | 'problem'>('stdin');
  const [execution, setExecution] = useState<ExecutionRecordPublic | null>(null);
  const [execError, setExecError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [traceDoc, setTraceDoc] = useState<ExecutionTraceDocument | null>(null);
  const [activeTraceLine, setActiveTraceLine] = useState<number | null>(null);
  const [previousTraceLine, setPreviousTraceLine] = useState<number | null>(null);
  const [liveCodeHash, setLiveCodeHash] = useState<string>('');
  const [liveInputHash, setLiveInputHash] = useState<string>('');
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const [partialRecovery, setPartialRecovery] = useState<PartialRecoveryResult | null>(null);

  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const hydratedRef = useRef(false);

  const isStaleTrace = Boolean(
    traceDoc &&
    ((liveCodeHash && traceDoc.sourceHash && liveCodeHash !== traceDoc.sourceHash) ||
      (liveInputHash && traceDoc.inputHash && liveInputHash !== traceDoc.inputHash)),
  );

  const isRunning = Boolean(execution && !TERMINAL_STATUSES.has(execution.status));

  const activeExercise = useMemo(
    () => STARTER_EXERCISES.find((e) => e.id === problemId) ?? STARTER_EXERCISES[0]!,
    [problemId],
  );

  const resolvedMonacoTheme = useMemo(() => {
    if (theme === 'dark') return 'vs-dark';
    if (theme === 'light') return 'light';
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'vs-dark';
    }
    return 'light';
  }, [theme]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;

    if (urlProblemSlug) {
      setLoadingDraft(true);
      void Promise.all([
        apiRequest<{ problem: ProblemDetailPublic }>(`/problems/${urlProblemSlug}`, {
          accessToken,
        }),
        apiRequest<{ submissions: SubmissionPublic[] }>(`/problems/${urlProblemSlug}/submissions`, {
          accessToken,
        }),
      ])
        .then(([probRes, subRes]) => {
          if (!active) return;
          const p = probRes.problem;
          setActiveProblem(p);
          setProblemId(p.slug);
          setCode(p.starterCode);
          setStdin(p.visibleTestCases[0]?.stdin ?? '');
          setCustomTestCases(
            p.visibleTestCases.map((tc) => ({
              id: tc.id,
              name: tc.name,
              stdin: tc.stdin,
              expectedOutput: tc.expectedOutput,
            })),
          );
          setPastSubmissions(subRes.submissions);
          setSubmissionResult(subRes.submissions[0] ?? null);
          setIoTab('problem');
          setSaveState('saved');
          hydratedRef.current = true;
        })
        .catch(() => {
          if (!active) return;
          hydratedRef.current = true;
        })
        .finally(() => {
          if (active) setLoadingDraft(false);
        });
      return () => {
        active = false;
      };
    }

    setActiveProblem(null);
    void apiRequest<WorkspaceDraftPayload>('/workspace/draft', { accessToken })
      .then((res) => {
        if (!active) return;
        setProblemId(res.draft.problemId);
        setCode(res.draft.code);
        setStdin(res.draft.stdin);
        setCustomTestCases(res.draft.customTestCases);
        setEditorSettings(res.draft.editorSettings);
        setSaveState('saved');
        hydratedRef.current = true;
      })
      .catch(() => {
        if (!active) return;
        hydratedRef.current = true;
      })
      .finally(() => {
        if (active) setLoadingDraft(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken, urlProblemSlug]);

  const persistDraft = useCallback(async () => {
    if (!accessToken) return;
    setSaveState('saving');
    try {
      await apiRequest<WorkspaceDraftPayload>('/workspace/draft', {
        method: 'PUT',
        accessToken,
        body: JSON.stringify({
          draftKey: 'default',
          problemId,
          language: 'java',
          code,
          stdin,
          customTestCases,
          editorSettings,
        }),
      });
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  }, [accessToken, code, customTestCases, editorSettings, problemId, stdin]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    setSaveState('dirty');
    const timer = setTimeout(() => {
      void persistDraft();
    }, 900);
    return () => clearTimeout(timer);
  }, [code, stdin, customTestCases, editorSettings, problemId, persistDraft]);

  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!model) return;

    const markers: monaco.editor.IMarkerData[] = (execution?.compileDiagnostics ?? []).map((d) => ({
      severity: d.kind === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
      startLineNumber: Math.max(1, d.line),
      startColumn: Math.max(1, d.column),
      endLineNumber: Math.max(1, d.line),
      endColumn: Math.max(2, d.column + 1),
      message: d.message,
    }));

    monaco.editor.setModelMarkers(model, 'codelens-javac', markers);
  }, [execution?.compileDiagnostics]);

  useEffect(() => {
    let active = true;
    const encode = new TextEncoder().encode(code);
    void crypto.subtle.digest('SHA-256', encode).then((buf) => {
      if (!active) return;
      const hex = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      setLiveCodeHash(hex);
    });
    const inEncode = new TextEncoder().encode(stdin);
    void crypto.subtle.digest('SHA-256', inEncode).then((buf) => {
      if (!active) return;
      const hex = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      setLiveInputHash(hex);
    });
    return () => {
      active = false;
    };
  }, [code, stdin]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (!decorationsRef.current) {
      decorationsRef.current = editor.createDecorationsCollection([]);
    }

    const nextDecorations: monaco.editor.IModelDeltaDecoration[] = breakpoints.map((line) => ({
      range: new monaco.Range(line, 1, line, 1),
      options: {
        isWholeLine: false,
        glyphMarginClassName: 'codelens-breakpoint-glyph',
      },
    }));

    if (previousTraceLine && previousTraceLine >= 1 && previousTraceLine !== activeTraceLine) {
      nextDecorations.push({
        range: new monaco.Range(previousTraceLine, 1, previousTraceLine, 1),
        options: {
          isWholeLine: true,
          className: 'codelens-previous-line',
          glyphMarginClassName: 'codelens-previous-glyph',
        },
      });
    }

    if (activeTraceLine && activeTraceLine >= 1) {
      nextDecorations.push({
        range: new monaco.Range(activeTraceLine, 1, activeTraceLine, 1),
        options: {
          isWholeLine: true,
          className: 'codelens-active-line',
          glyphMarginClassName: 'codelens-active-glyph',
        },
      });
      editor.revealLineInCenterIfOutsideViewport(activeTraceLine);
    }

    decorationsRef.current.set(nextDecorations);
  }, [activeTraceLine, breakpoints, previousTraceLine]);

  useEffect(() => {
    if (!execution || execution.mode !== 'visualize' || !execution.trace) return;
    const parsed = ExecutionTraceDocumentSchema.safeParse(execution.trace);
    if (parsed.success) {
      setTraceDoc(parsed.data);
    }
  }, [execution]);

  useEffect(() => {
    if (!execution || !accessToken || TERMINAL_STATUSES.has(execution.status)) {
      return;
    }

    const socket = io('/', { withCredentials: true });
    socket.emit('execution:subscribe', execution.id);

    const poll = () => {
      void apiRequest<{ execution: ExecutionRecordPublic }>(`/executions/${execution.id}`, {
        accessToken,
      })
        .then((res) => setExecution(res.execution))
        .catch(() => undefined);
    };

    socket.on('execution:event', poll);
    const interval = setInterval(poll, 500);

    return () => {
      clearInterval(interval);
      socket.disconnect();
    };
  }, [accessToken, execution]);

  const startExecution = useCallback(
    async (mode: 'run' | 'visualize', partialSimulation = false) => {
      if (!accessToken) return;
      const stripped = code
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '')
        .trim();
      if (!stripped) {
        setIoTab('output');
        setNotice('Please enter executable Java code before running or visualizing.');
        setExecError(null);
        return;
      }
      setIoTab('output');
      setExecError(null);
      setNotice(null);
      if (!partialSimulation) {
        setPartialRecovery(null);
      }
      if (mode === 'visualize') {
        setTraceDoc(null);
        setActiveTraceLine(null);
        setPreviousTraceLine(null);
      }
      try {
        if (partialSimulation) {
          const rec = await apiRequest<PartialRecoveryResult>('/executions/partial-recover', {
            method: 'POST',
            accessToken,
            body: JSON.stringify({ sourceCode: code }),
          });
          setPartialRecovery(rec);
          if (!rec.canSimulate) {
            setExecError(rec.unrecoverableReason ?? 'Incomplete syntax cannot be simulated');
            return;
          }
        }

        let sourceToRun = code;
        if (activeProblem?.challengeType === 'function_signature' && !partialSimulation) {
          const prep = await apiRequest<{ runnableSource: string }>(
            `/problems/${activeProblem.slug}/prepare-run`,
            {
              method: 'POST',
              accessToken,
              body: JSON.stringify({ sourceCode: code }),
            },
          );
          sourceToRun = prep.runnableSource;
        }

        const res = await apiRequest<{ execution: ExecutionRecordPublic }>('/executions', {
          method: 'POST',
          accessToken,
          body: JSON.stringify({
            mode,
            language: 'java',
            sourceCode: sourceToRun,
            stdin,
            testCases: mode === 'run' ? customTestCases : [],
            partialSimulation,
          }),
        });
        setExecution(res.execution);
      } catch (err) {
        setExecError(err instanceof ApiClientError ? err.message : 'Failed to start execution');
      }
    },
    [accessToken, activeProblem, code, customTestCases, stdin],
  );

  const toggleBreakpointAtCursor = useCallback(() => {
    const line = editorRef.current?.getPosition()?.lineNumber;
    if (!line) return;
    setBreakpoints((prev) =>
      prev.includes(line) ? prev.filter((l) => l !== line) : [...prev, line].sort((a, b) => a - b),
    );
  }, []);

  const handleCancel = useCallback(async () => {
    if (!accessToken || !execution) return;
    try {
      const res = await apiRequest<{ execution: ExecutionRecordPublic }>(
        `/executions/${execution.id}`,
        {
          method: 'DELETE',
          accessToken,
        },
      );
      setExecution(res.execution);
    } catch (err) {
      setExecError(err instanceof ApiClientError ? err.message : 'Failed to cancel execution');
    }
  }, [accessToken, execution]);

  const handleJudgeSubmit = useCallback(async () => {
    if (!accessToken) return;
    setIoTab('output');
    setExecError(null);
    setNotice(null);

    if (!activeProblem) {
      setNotice(
        'Open a challenge from Problem Bank (/problems) to judge your code against visible + hidden test suites.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = urlContestId
        ? `/contests/${urlContestId}/submit`
        : `/problems/${activeProblem.slug}/submit`;
      const res = await apiRequest<{ submission: SubmissionPublic }>(endpoint, {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          sourceCode: code,
          predictedOutput:
            activeProblem.challengeType === 'predict_output' ? predictedOutput : undefined,
          problemSlug: activeProblem.slug,
        }),
      });
      setSubmissionResult(res.submission);
      setPastSubmissions((prev) => [res.submission, ...prev.slice(0, 9)]);
    } catch (err) {
      setExecError(err instanceof ApiClientError ? err.message : 'Submission failed');
    } finally {
      setIsSubmitting(false);
    }
  }, [accessToken, activeProblem, code, predictedOutput, urlContestId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void persistDraft();
      } else if (mod && e.shiftKey && e.key === 'Enter') {
        e.preventDefault();
        void startExecution('visualize');
      } else if (mod && e.key === 'Enter') {
        e.preventDefault();
        void startExecution('run');
      } else if (e.key === 'F11') {
        e.preventDefault();
        setIsFullscreen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [persistDraft, startExecution]);

  const handleLoadExercise = (exerciseId: string) => {
    const ex = STARTER_EXERCISES.find((item) => item.id === exerciseId);
    if (!ex) return;
    if (urlProblemSlug) {
      setSearchParams({});
    }
    setActiveProblem(null);
    setProblemId(ex.id);
    setCode(ex.starterCode);
    setStdin(ex.sampleInput);
  };

  const addTestCase = () => {
    setCustomTestCases((prev) => [
      ...prev,
      {
        id: `tc-${Date.now()}`,
        name: `Test ${prev.length + 1}`,
        stdin: '',
        expectedOutput: '',
      },
    ]);
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-background p-3'
          : 'flex h-[calc(100vh-7.5rem)] min-h-[580px] flex-col gap-3'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card/95 px-3.5 py-2.5 shadow-sm backdrop-blur">
        <div className="flex items-center gap-2.5">
          <div className="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-blue-500 to-cyan-400" />
          <span className="text-sm font-semibold tracking-tight">Java Studio</span>
          <Badge variant="outline" className="font-mono text-[10px]">
            Java 21+
          </Badge>
          <Badge
            variant={
              saveState === 'saved'
                ? 'success'
                : saveState === 'error'
                  ? 'destructive'
                  : 'secondary'
            }
          >
            {saveState === 'saved' && (
              <span className="flex items-center gap-1">
                <Check className="h-3 w-3" /> Saved
              </span>
            )}
            {saveState === 'saving' && 'Saving...'}
            {saveState === 'dirty' && 'Unsaved changes'}
            {saveState === 'error' && 'Save failed'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void persistDraft()}
            title="Ctrl/Cmd + S"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </Button>
          {isRunning ? (
            <Button size="sm" variant="destructive" onClick={() => void handleCancel()}>
              <Square className="h-3.5 w-3.5" />
              Cancel
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                className="bg-emerald-600 text-white shadow-sm hover:bg-emerald-500"
                onClick={() => void startExecution('run')}
                title="Ctrl/Cmd + Enter"
              >
                <Play className="h-3.5 w-3.5" />
                Run
              </Button>
              <Button
                size="sm"
                className="bg-gradient-to-r from-indigo-600 to-sky-600 text-white shadow-sm hover:from-indigo-500 hover:to-sky-500"
                onClick={() => void startExecution('visualize')}
                title="Ctrl/Cmd + Shift + Enter"
              >
                <Eye className="h-3.5 w-3.5" />
                Visualize
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void startExecution('visualize', true)}
                title="Simulate incomplete snippet without modifying original code"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Partial Sim
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant={breakpoints.length > 0 ? 'secondary' : 'outline'}
            onClick={toggleBreakpointAtCursor}
            title="Toggle breakpoint at cursor line"
          >
            <CircleDot className="h-3.5 w-3.5" />
            BP ({breakpoints.length})
          </Button>
          <Button
            size="sm"
            variant={mentorOpen ? 'secondary' : 'outline'}
            onClick={() => setMentorOpen((v) => !v)}
          >
            <Bot className="h-3.5 w-3.5" />
            AI Mentor
          </Button>
          <Button
            size="sm"
            variant="default"
            disabled={isSubmitting}
            onClick={() => void handleJudgeSubmit()}
          >
            <Send className="h-3.5 w-3.5" />
            {isSubmitting ? 'Judging...' : 'Submit'}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Editor settings"
            onClick={() => setShowSettings((v) => !v)}
          >
            <Settings className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Toggle fullscreen editor"
            onClick={() => setIsFullscreen((v) => !v)}
            title="F11"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {showSettings && (
        <div className="flex flex-wrap items-end gap-4 rounded-lg border bg-card p-3 text-xs">
          <div className="space-y-1">
            <Label htmlFor="ws-font" className="text-xs">
              Font Size
            </Label>
            <Input
              id="ws-font"
              type="number"
              min={10}
              max={28}
              value={editorSettings.fontSize}
              onChange={(e) =>
                setEditorSettings((s) => ({
                  ...s,
                  fontSize: Math.min(28, Math.max(10, Number(e.target.value) || 14)),
                }))
              }
              className="h-8 w-20"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ws-tab" className="text-xs">
              Tab Size
            </Label>
            <select
              id="ws-tab"
              value={editorSettings.tabSize}
              onChange={(e) =>
                setEditorSettings((s) => ({ ...s, tabSize: Number(e.target.value) }))
              }
              className="h-8 rounded-md border border-input bg-background px-2"
            >
              <option value={2}>2 spaces</option>
              <option value={4}>4 spaces</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ws-wrap" className="text-xs">
              Word Wrap
            </Label>
            <select
              id="ws-wrap"
              value={editorSettings.wordWrap}
              onChange={(e) =>
                setEditorSettings((s) => ({ ...s, wordWrap: e.target.value as 'on' | 'off' }))
              }
              className="h-8 rounded-md border border-input bg-background px-2"
            >
              <option value="off">Off</option>
              <option value="on">On</option>
            </select>
          </div>
          <label className="flex items-center gap-2 pb-1">
            <input
              type="checkbox"
              checked={editorSettings.minimap}
              onChange={(e) => setEditorSettings((s) => ({ ...s, minimap: e.target.checked }))}
            />
            Minimap
          </label>
          <span className="ml-auto pb-1 text-muted-foreground">
            Shortcuts: Cmd/Ctrl+S Save · Cmd/Ctrl+Enter Run · Cmd/Ctrl+Shift+Enter Visualize · F11
            Fullscreen
          </span>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        {loadingDraft ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Loading workspace draft...
          </div>
        ) : (
          <Group orientation="horizontal" className="h-full">
            <Panel defaultSize="40%" minSize="26%" className="flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-3 py-1.5 text-xs">
                <div className="flex items-center gap-2">
                  <Label htmlFor="exercise-select" className="text-[11px] text-muted-foreground">
                    Example:
                  </Label>
                  <select
                    id="exercise-select"
                    value={problemId}
                    onChange={(e) => handleLoadExercise(e.target.value)}
                    className="h-7 max-w-[210px] rounded border border-input bg-background px-2 text-xs"
                  >
                    {STARTER_EXERCISES.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {activeTraceLine ? `Active L${activeTraceLine}` : 'Ready'}
                  {previousTraceLine ? ` · Prev L${previousTraceLine}` : ''}
                </span>
              </div>

              <Group orientation="vertical" className="min-h-0 flex-1">
                <Panel defaultSize="64%" minSize="25%" className="min-h-0">
                  <Editor
                    height="100%"
                    language="java"
                    theme={resolvedMonacoTheme}
                    value={code}
                    onMount={(editor) => {
                      editorRef.current = editor;
                    }}
                    onChange={(val) => setCode(val ?? '')}
                    options={{
                      fontSize: editorSettings.fontSize,
                      tabSize: editorSettings.tabSize,
                      wordWrap: editorSettings.wordWrap,
                      minimap: { enabled: editorSettings.minimap },
                      lineNumbers: 'on',
                      glyphMargin: true,
                      automaticLayout: true,
                      scrollBeyondLastLine: false,
                      quickSuggestions: true,
                    }}
                  />
                </Panel>

                <Separator className="h-1.5 cursor-row-resize bg-border transition-colors hover:bg-primary/60" />

                <Panel defaultSize="36%" minSize="18%" className="flex flex-col overflow-hidden">
                  <div className="flex flex-wrap items-center gap-1 border-b bg-muted/30 px-3 py-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setIoTab('stdin')}
                      className={`rounded px-2.5 py-1 font-medium ${ioTab === 'stdin' ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
                    >
                      Input (stdin)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIoTab('tests')}
                      className={`rounded px-2.5 py-1 font-medium ${ioTab === 'tests' ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
                    >
                      Tests ({customTestCases.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setIoTab('output')}
                      className={`rounded px-2.5 py-1 font-medium ${ioTab === 'output' ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
                    >
                      Output Console
                    </button>
                    <button
                      type="button"
                      onClick={() => setIoTab('problem')}
                      className={`rounded px-2.5 py-1 font-medium ${ioTab === 'problem' ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
                    >
                      {activeProblem ? 'Problem' : 'Instructions'}
                    </button>
                  </div>

                  <div className="min-h-0 flex-1 overflow-auto p-3">
                    {ioTab === 'problem' && (
                      <div className="space-y-3 text-xs">
                        {activeProblem ? (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h2 className="text-sm font-semibold">{activeProblem.title}</h2>
                              <Badge
                                variant={
                                  activeProblem.difficulty === 'easy'
                                    ? 'success'
                                    : activeProblem.difficulty === 'medium'
                                      ? 'warning'
                                      : 'destructive'
                                }
                                className="capitalize"
                              >
                                {activeProblem.difficulty}
                              </Badge>
                            </div>
                            <p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">
                              {activeProblem.description}
                            </p>
                            {activeProblem.challengeType === 'predict_output' ? (
                              <div className="space-y-1.5 rounded-md border bg-muted/40 p-2.5">
                                <Label htmlFor="predict-out" className="text-xs font-semibold">
                                  Your Predicted Stdout
                                </Label>
                                <textarea
                                  id="predict-out"
                                  rows={3}
                                  value={predictedOutput}
                                  onChange={(e) => setPredictedOutput(e.target.value)}
                                  placeholder="Type exact program stdout..."
                                  className="w-full rounded border bg-background p-2 font-mono text-xs"
                                />
                              </div>
                            ) : (
                              activeProblem.visibleTestCases.map((tc) => (
                                <div
                                  key={tc.id}
                                  className="space-y-1 rounded-md border bg-muted/40 p-2"
                                >
                                  <div className="font-semibold">{tc.name}</div>
                                  <pre className="whitespace-pre-wrap font-mono text-muted-foreground">
                                    In: {tc.stdin || '(none)'}
                                  </pre>
                                  <pre className="whitespace-pre-wrap font-mono text-muted-foreground">
                                    Out: {tc.expectedOutput}
                                  </pre>
                                </div>
                              ))
                            )}
                            {pastSubmissions.length > 0 && (
                              <div className="space-y-1">
                                <div className="font-semibold">Recent Submissions</div>
                                {pastSubmissions.slice(0, 4).map((sub) => (
                                  <div
                                    key={sub.id}
                                    className="flex items-center justify-between rounded border px-2 py-1"
                                  >
                                    <span>{sub.verdict}</span>
                                    <span className="text-muted-foreground">
                                      {sub.passedCount}/{sub.totalCount} · {sub.runtimeMs}ms
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <h2 className="text-sm font-semibold">{activeExercise.title}</h2>
                              <Badge variant="secondary">{activeExercise.difficulty}</Badge>
                            </div>
                            <p className="text-muted-foreground">{activeExercise.description}</p>
                            <div className="grid gap-2 sm:grid-cols-2">
                              <div className="rounded border bg-muted/40 p-2">
                                <div className="font-semibold">Sample Input</div>
                                <pre className="mt-1 whitespace-pre-wrap font-mono text-muted-foreground">
                                  {activeExercise.sampleInput || '(none)'}
                                </pre>
                              </div>
                              <div className="rounded border bg-muted/40 p-2">
                                <div className="font-semibold">Expected Output</div>
                                <pre className="mt-1 whitespace-pre-wrap font-mono text-muted-foreground">
                                  {activeExercise.sampleOutput}
                                </pre>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {ioTab === 'stdin' && (
                      <textarea
                        aria-label="Standard input"
                        value={stdin}
                        onChange={(e) => setStdin(e.target.value)}
                        placeholder="Enter program stdin here..."
                        className="h-full min-h-[90px] w-full resize-none rounded-md border bg-background p-2 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                    )}

                    {ioTab === 'tests' && (
                      <div className="space-y-2">
                        <div className="flex justify-between">
                          <span className="text-xs text-muted-foreground">
                            Executed sequentially during Run mode
                          </span>
                          <Button size="sm" variant="outline" onClick={addTestCase}>
                            <Plus className="h-3.5 w-3.5" /> Add Case
                          </Button>
                        </div>
                        {customTestCases.map((tc, idx) => (
                          <div
                            key={tc.id}
                            className="grid gap-2 rounded-md border p-2 sm:grid-cols-3"
                          >
                            <Input
                              value={tc.name}
                              onChange={(e) =>
                                setCustomTestCases((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, name: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="Name"
                              className="h-8 text-xs"
                            />
                            <Input
                              value={tc.stdin}
                              onChange={(e) =>
                                setCustomTestCases((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, stdin: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="stdin"
                              className="h-8 font-mono text-xs"
                            />
                            <div className="flex gap-1">
                              <Input
                                value={tc.expectedOutput}
                                onChange={(e) =>
                                  setCustomTestCases((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? { ...item, expectedOutput: e.target.value }
                                        : item,
                                    ),
                                  )
                                }
                                placeholder="Expected stdout"
                                className="h-8 font-mono text-xs"
                              />
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 shrink-0"
                                aria-label="Remove test case"
                                onClick={() =>
                                  setCustomTestCases((prev) => prev.filter((_, i) => i !== idx))
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {ioTab === 'output' && (
                      <div className="space-y-3 text-xs">
                        {execError && (
                          <div className="rounded-md bg-destructive/10 p-2.5 text-destructive">
                            {execError}
                          </div>
                        )}
                        {partialRecovery?.recovered && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/10 p-2.5">
                            <div>
                              <span className="font-semibold text-primary">
                                Temporary Repair Applied for Simulation:
                              </span>{' '}
                              {partialRecovery.repairs.join('; ')}
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => {
                                setCode(partialRecovery.simulatedSource);
                                setPartialRecovery(null);
                              }}
                            >
                              Apply Repair to Editor
                            </Button>
                          </div>
                        )}
                        {notice && (
                          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-800 dark:text-amber-300">
                            {notice}
                          </div>
                        )}
                        {submissionResult && (
                          <div className="space-y-2 rounded-md border bg-muted/30 p-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant={
                                    submissionResult.verdict === 'Accepted'
                                      ? 'success'
                                      : 'destructive'
                                  }
                                >
                                  {submissionResult.verdict}
                                </Badge>
                                <span className="font-medium">
                                  {submissionResult.passedCount}/{submissionResult.totalCount} tests
                                  passed
                                </span>
                              </div>
                              <span className="text-muted-foreground">
                                {submissionResult.runtimeMs} ms
                              </span>
                            </div>
                            {submissionResult.compileDiagnostics.length > 0 && (
                              <div className="space-y-1 rounded border border-destructive/40 bg-destructive/10 p-2 font-mono">
                                {submissionResult.compileDiagnostics.map((d, i) => (
                                  <div key={i}>
                                    Line {d.line}: {d.message}
                                  </div>
                                ))}
                              </div>
                            )}
                            {submissionResult.testCaseSummaries.length > 0 && (
                              <div className="grid gap-1 sm:grid-cols-2">
                                {submissionResult.testCaseSummaries.map((tc) => (
                                  <div
                                    key={tc.caseNumber}
                                    className="flex items-center justify-between rounded border bg-background px-2 py-1"
                                  >
                                    <span>{tc.name}</span>
                                    <Badge variant={tc.passed ? 'success' : 'destructive'}>
                                      {tc.passed ? 'PASS' : tc.status}
                                    </Badge>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        {execution && (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant={
                                  execution.status === 'completed'
                                    ? 'success'
                                    : execution.status === 'queued' ||
                                        execution.status === 'compiling' ||
                                        execution.status === 'running'
                                      ? 'secondary'
                                      : 'destructive'
                                }
                              >
                                {execution.status}
                              </Badge>
                              <Badge variant="outline">{execution.mode}</Badge>
                              {execution.durationMs !== null && (
                                <span className="text-muted-foreground">
                                  {execution.durationMs} ms
                                </span>
                              )}
                              {execution.exitCode !== null && (
                                <span className="text-muted-foreground">
                                  Exit {execution.exitCode}
                                </span>
                              )}
                            </div>

                            {execution.compileDiagnostics.length > 0 && (
                              <div className="space-y-1 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 font-mono">
                                {execution.compileDiagnostics.map((d, i) => (
                                  <div key={i}>
                                    {d.file}:{d.line}:{d.column} [{d.kind}] {d.message}
                                  </div>
                                ))}
                              </div>
                            )}

                            {execution.stdout && (
                              <div>
                                <div className="mb-1 flex items-center justify-between font-semibold">
                                  <span>stdout</span>
                                  {activeExercise.sampleOutput && (
                                    <Badge
                                      variant={
                                        execution.stdout.trim() ===
                                        activeExercise.sampleOutput.trim()
                                          ? 'success'
                                          : 'warning'
                                      }
                                    >
                                      {execution.stdout.trim() ===
                                      activeExercise.sampleOutput.trim()
                                        ? 'Matches Sample Expected'
                                        : 'Differs from Sample Expected'}
                                    </Badge>
                                  )}
                                </div>
                                <pre className="whitespace-pre-wrap rounded-md border bg-muted/40 p-2.5 font-mono">
                                  {execution.stdout}
                                </pre>
                              </div>
                            )}

                            {execution.stderr && (
                              <div>
                                <div className="mb-1 font-semibold text-destructive">stderr</div>
                                <pre className="whitespace-pre-wrap rounded-md border border-destructive/30 bg-destructive/10 p-2.5 font-mono text-destructive">
                                  {execution.stderr}
                                </pre>
                              </div>
                            )}

                            {execution.testCaseResults.length > 0 && (
                              <div className="space-y-1.5">
                                <div className="font-semibold">Custom Test Cases</div>
                                {execution.testCaseResults.map((tc) => (
                                  <div
                                    key={tc.id}
                                    className="flex items-center justify-between rounded border p-2"
                                  >
                                    <span className="font-medium">{tc.name}</span>
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono text-muted-foreground">
                                        {tc.stdout.trim() || tc.status}
                                      </span>
                                      <Badge variant={tc.passed ? 'success' : 'destructive'}>
                                        {tc.passed ? 'Passed' : 'Failed'}
                                      </Badge>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        {!execution && !execError && !notice && (
                          <p className="text-muted-foreground">
                            Click Run (Ctrl/Cmd+Enter) or Visualize (Ctrl/Cmd+Shift+Enter).
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </Panel>
              </Group>
            </Panel>

            <Separator className="w-1.5 cursor-col-resize bg-border transition-colors hover:bg-primary/60" />

            <Panel defaultSize="60%" minSize="30%">
              <VisualizationWorkspace3D
                traceDoc={traceDoc}
                onActiveLineChange={setActiveTraceLine}
                onPreviousLineChange={setPreviousTraceLine}
                expectedOutput={
                  activeProblem?.visibleTestCases[0]?.expectedOutput ?? activeExercise.sampleOutput
                }
                isStale={isStaleTrace}
                isDark={resolvedMonacoTheme === 'vs-dark'}
                isSimulating={isRunning}
                partialSimulation={Boolean(execution?.partialSimulation)}
                repairs={execution?.repairs ?? []}
                breakpoints={breakpoints}
                onSimulate={() => void startExecution('visualize', false)}
                onStopActiveExecution={() => void handleCancel()}
              />
            </Panel>
          </Group>
        )}
      </div>

      <AiMentorDrawer
        open={mentorOpen}
        onClose={() => setMentorOpen(false)}
        sourceCode={code}
        executionId={execution?.id}
        problemSlug={activeProblem?.slug}
        contestId={urlContestId}
      />
    </div>
  );
}
