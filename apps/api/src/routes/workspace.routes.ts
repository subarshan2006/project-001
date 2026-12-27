import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { WorkspaceDraftModel } from '../models/WorkspaceDraft.js';

export const DEFAULT_JAVA_CODE = `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.hasNextInt() ? sc.nextInt() : 5;
        int sum = 0;
        for (int i = 1; i <= n; i++) {
            sum += i;
        }
        System.out.println("Sum = " + sum);
    }
}
`;

const CustomTestCaseSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  stdin: z.string().max(32768).default(''),
  expectedOutput: z.string().max(32768).default(''),
});

const EditorSettingsSchema = z.object({
  fontSize: z.number().int().min(10).max(28).default(14),
  tabSize: z.number().int().min(2).max(8).default(4),
  wordWrap: z.enum(['on', 'off']).default('off'),
  minimap: z.boolean().default(false),
});

const SaveDraftSchema = z.object({
  draftKey: z.string().min(1).max(64).default('default'),
  problemId: z.string().min(1).max(64).default('sandbox'),
  language: z.literal('java').default('java'),
  code: z.string().max(102400),
  stdin: z.string().max(32768).default(''),
  customTestCases: z.array(CustomTestCaseSchema).max(20).default([]),
  editorSettings: EditorSettingsSchema.default({
    fontSize: 14,
    tabSize: 4,
    wordWrap: 'off',
    minimap: false,
  }),
});

export const workspaceRouter = Router();

workspaceRouter.use(requireAuth);

workspaceRouter.get('/draft', async (req: AuthenticatedRequest, res, next) => {
  try {
    const draftKey =
      typeof req.query['draftKey'] === 'string' && req.query['draftKey']
        ? req.query['draftKey']
        : 'default';

    const existing = await WorkspaceDraftModel.findOne({
      userId: req.authUser!._id,
      draftKey,
    });

    if (!existing) {
      res.json({
        success: true,
        data: {
          draft: {
            draftKey,
            problemId: 'sandbox',
            language: 'java' as const,
            code: DEFAULT_JAVA_CODE,
            stdin: '5\n',
            customTestCases: [
              { id: 'tc-1', name: 'Sample 1', stdin: '5\n', expectedOutput: 'Sum = 15' },
            ],
            editorSettings: {
              fontSize: 14,
              tabSize: 4,
              wordWrap: 'off' as const,
              minimap: false,
            },
            updatedAt: new Date().toISOString(),
          },
        },
      });
      return;
    }

    res.json({
      success: true,
      data: {
        draft: {
          draftKey: existing.draftKey,
          problemId: existing.problemId,
          language: existing.language,
          code: existing.code,
          stdin: existing.stdin,
          customTestCases: existing.customTestCases,
          editorSettings: existing.editorSettings,
          updatedAt: existing.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

workspaceRouter.put('/draft', async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = SaveDraftSchema.parse(req.body);
    const updated = await WorkspaceDraftModel.findOneAndUpdate(
      { userId: req.authUser!._id, draftKey: body.draftKey },
      {
        $set: {
          problemId: body.problemId,
          language: body.language,
          code: body.code,
          stdin: body.stdin,
          customTestCases: body.customTestCases,
          editorSettings: body.editorSettings,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    res.json({
      success: true,
      data: {
        draft: {
          draftKey: updated.draftKey,
          problemId: updated.problemId,
          language: updated.language,
          code: updated.code,
          stdin: updated.stdin,
          customTestCases: updated.customTestCases,
          editorSettings: updated.editorSettings,
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});
