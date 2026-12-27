import type {
  ChallengeType,
  ProblemDifficulty,
  ProblemVisibleTestCase,
} from '@codelens/shared-types';
import { ProblemModel, type HiddenTestCase } from '../models/Problem.js';

export interface SeedProblemInput {
  slug: string;
  title: string;
  difficulty: ProblemDifficulty;
  topics: string[];
  challengeType: ChallengeType;
  description: string;
  constraints: string[];
  starterCode: string;
  functionHarness?: string;
  referenceSolution: string;
  visibleTestCases: ProblemVisibleTestCase[];
  hiddenTestCases: HiddenTestCase[];
  timeLimitMs?: number;
  isDailyChallenge?: boolean;
}

const DEFAULT_STDIN_STARTER = `import java.util.*;

public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    // Read input from stdin and print output
  }
}
`;

function makeStd(
  slug: string,
  title: string,
  difficulty: ProblemDifficulty,
  topics: string[],
  description: string,
  constraints: string[],
  referenceSolution: string,
  samples: Array<[string, string, string?]>,
  hidden: Array<[string, string]>,
  opts?: { starterCode?: string; challengeType?: ChallengeType; isDailyChallenge?: boolean },
): SeedProblemInput {
  return {
    slug,
    title,
    difficulty,
    topics,
    challengeType: opts?.challengeType ?? 'standard',
    description,
    constraints,
    starterCode: opts?.starterCode ?? DEFAULT_STDIN_STARTER,
    referenceSolution,
    visibleTestCases: samples.map(([stdin, expectedOutput, explanation], idx) => ({
      id: `v-${idx + 1}`,
      name: `Sample ${idx + 1}`,
      stdin,
      expectedOutput,
      explanation,
    })),
    hiddenTestCases: hidden.map(([stdin, expectedOutput], idx) => ({
      id: `h-${idx + 1}`,
      name: `Hidden ${idx + 1}`,
      stdin,
      expectedOutput,
    })),
    isDailyChallenge: opts?.isDailyChallenge ?? false,
  };
}

function makePredict(
  slug: string,
  title: string,
  difficulty: ProblemDifficulty,
  topics: string[],
  description: string,
  codeSnippet: string,
  expectedOutput: string,
): SeedProblemInput {
  return {
    slug,
    title,
    difficulty,
    topics,
    challengeType: 'predict_output',
    description,
    constraints: ['Enter the exact stdout produced by the Java program above.'],
    starterCode: codeSnippet,
    referenceSolution: codeSnippet,
    visibleTestCases: [
      {
        id: 'v-1',
        name: 'Program Output',
        stdin: '',
        expectedOutput,
        explanation: 'Predicted stdout must match line-by-line (trailing spaces ignored).',
      },
    ],
    hiddenTestCases: [],
  };
}

export const SEED_PROBLEMS: SeedProblemInput[] = [
  // 1 (Daily Challenge + Standard)
  makeStd(
    'two-sum-indices',
    'Two Sum Indices',
    'easy',
    ['Arrays', 'Hashing'],
    'Given `n` followed by `n` integers and `target`, print the 0-based indices `i j` (`i < j`) of the two numbers adding up to `target`.',
    ['2 <= n <= 10^4', 'Exactly one valid pair exists'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    int target = sc.nextInt();
    Map<Integer, Integer> seen = new HashMap<>();
    for (int i = 0; i < n; i++) {
      int need = target - a[i];
      if (seen.containsKey(need)) {
        System.out.println(seen.get(need) + " " + i);
        return;
      }
      seen.put(a[i], i);
    }
  }
}`,
    [
      ['4\n2 7 11 15\n9\n', '0 1', '2 + 7 = 9'],
      ['3\n3 2 4\n6\n', '1 2', '2 + 4 = 6'],
    ],
    [
      ['2\n3 3\n6\n', '0 1'],
      ['5\n-1 4 8 2 9\n7\n', '0 2'],
    ],
    { isDailyChallenge: true },
  ),

  // 2 (Function signature harness mode)
  {
    slug: 'fn-max-subarray',
    title: 'Maximum Subarray Sum (Function Mode)',
    difficulty: 'medium',
    topics: ['Arrays', 'Dynamic Programming'],
    challengeType: 'function_signature',
    description:
      'Implement `Solution.maxSubArray(int[] nums)` returning the maximum contiguous subarray sum. Only edit inside `class Solution`.',
    constraints: ['1 <= nums.length <= 10^5', '-10^4 <= nums[i] <= 10^4'],
    starterCode: `class Solution {
  public int maxSubArray(int[] nums) {
    // Write Kadane's algorithm here
    return 0;
  }
}
`,
    functionHarness: `import java.util.*;

// SOLUTION_CODE

public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] nums = new int[n];
    for (int i = 0; i < n; i++) nums[i] = sc.nextInt();
    System.out.println(new Solution().maxSubArray(nums));
  }
}
`,
    referenceSolution: `class Solution {
  public int maxSubArray(int[] nums) {
    int best = nums[0], cur = nums[0];
    for (int i = 1; i < nums.length; i++) {
      cur = Math.max(nums[i], cur + nums[i]);
      best = Math.max(best, cur);
    }
    return best;
  }
}
`,
    visibleTestCases: [
      { id: 'v-1', name: 'Sample 1', stdin: '9\n-2 1 -3 4 -1 2 1 -5 4\n', expectedOutput: '6' },
      { id: 'v-2', name: 'Sample 2', stdin: '1\n5\n', expectedOutput: '5' },
    ],
    hiddenTestCases: [
      { id: 'h-1', name: 'Hidden 1', stdin: '5\n-5 -2 -8 -1 -4\n', expectedOutput: '-1' },
      { id: 'h-2', name: 'Hidden 2', stdin: '5\n1 2 3 4 5\n', expectedOutput: '15' },
    ],
  },

  // 3 (Function signature 2)
  {
    slug: 'fn-binary-search',
    title: 'Binary Search Index (Function Mode)',
    difficulty: 'easy',
    topics: ['Binary Search', 'Arrays'],
    challengeType: 'function_signature',
    description:
      'Implement `Solution.search(int[] nums, int target)` on a sorted ascending array, returning the 0-based index or `-1`.',
    constraints: ['1 <= nums.length <= 10^4', 'Array elements are strictly increasing'],
    starterCode: `class Solution {
  public int search(int[] nums, int target) {
    return -1;
  }
}
`,
    functionHarness: `import java.util.*;

// SOLUTION_CODE

public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] nums = new int[n];
    for (int i = 0; i < n; i++) nums[i] = sc.nextInt();
    int target = sc.nextInt();
    System.out.println(new Solution().search(nums, target));
  }
}
`,
    referenceSolution: `class Solution {
  public int search(int[] nums, int target) {
    int l = 0, r = nums.length - 1;
    while (l <= r) {
      int m = l + (r - l) / 2;
      if (nums[m] == target) return m;
      if (nums[m] < target) l = m + 1;
      else r = m - 1;
    }
    return -1;
  }
}
`,
    visibleTestCases: [
      { id: 'v-1', name: 'Sample 1', stdin: '6\n-1 0 3 5 9 12\n9\n', expectedOutput: '4' },
      { id: 'v-2', name: 'Sample 2', stdin: '6\n-1 0 3 5 9 12\n2\n', expectedOutput: '-1' },
    ],
    hiddenTestCases: [
      { id: 'h-1', name: 'Hidden 1', stdin: '1\n7\n7\n', expectedOutput: '0' },
      { id: 'h-2', name: 'Hidden 2', stdin: '4\n10 20 30 40\n10\n', expectedOutput: '0' },
    ],
  },

  // 4 (Function signature 3)
  {
    slug: 'fn-valid-parentheses',
    title: 'Balanced Brackets (Function Mode)',
    difficulty: 'easy',
    topics: ['Stacks & Queues', 'Strings'],
    challengeType: 'function_signature',
    description:
      'Implement `Solution.isValid(String s)` returning true iff `()[]{}` brackets balance cleanly.',
    constraints: ['1 <= s.length <= 10^4'],
    starterCode: `import java.util.*;

class Solution {
  public boolean isValid(String s) {
    return false;
  }
}
`,
    functionHarness: `import java.util.*;

// SOLUTION_CODE

public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    String s = sc.hasNextLine() ? sc.nextLine().trim() : "";
    System.out.println(new Solution().isValid(s));
  }
}
`,
    referenceSolution: `import java.util.*;

class Solution {
  public boolean isValid(String s) {
    Deque<Character> st = new ArrayDeque<>();
    for (char c : s.toCharArray()) {
      if (c == '(') st.push(')');
      else if (c == '[') st.push(']');
      else if (c == '{') st.push('}');
      else if (st.isEmpty() || st.pop() != c) return false;
    }
    return st.isEmpty();
  }
}
`,
    visibleTestCases: [
      { id: 'v-1', name: 'Sample 1', stdin: '()[]{}\n', expectedOutput: 'true' },
      { id: 'v-2', name: 'Sample 2', stdin: '([)]\n', expectedOutput: 'false' },
    ],
    hiddenTestCases: [
      { id: 'h-1', name: 'Hidden 1', stdin: '{[]}\n', expectedOutput: 'true' },
      { id: 'h-2', name: 'Hidden 2', stdin: '(\n', expectedOutput: 'false' },
    ],
  },

  // 5 (Function signature 4)
  {
    slug: 'fn-climbing-stairs',
    title: 'Climbing Stairs Ways (Function Mode)',
    difficulty: 'easy',
    topics: ['Dynamic Programming', 'Recursion & Math'],
    challengeType: 'function_signature',
    description: 'Return distinct ways to climb `n` stairs taking 1 or 2 steps at a time.',
    constraints: ['1 <= n <= 45'],
    starterCode: `class Solution {
  public int climbStairs(int n) {
    return 0;
  }
}
`,
    functionHarness: `import java.util.*;

// SOLUTION_CODE

public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    System.out.println(new Solution().climbStairs(sc.nextInt()));
  }
}
`,
    referenceSolution: `class Solution {
  public int climbStairs(int n) {
    if (n <= 2) return n;
    int a = 1, b = 2;
    for (int i = 3; i <= n; i++) {
      int c = a + b;
      a = b;
      b = c;
    }
    return b;
  }
}
`,
    visibleTestCases: [
      { id: 'v-1', name: 'Sample 1', stdin: '3\n', expectedOutput: '3' },
      { id: 'v-2', name: 'Sample 2', stdin: '5\n', expectedOutput: '8' },
    ],
    hiddenTestCases: [
      { id: 'h-1', name: 'Hidden 1', stdin: '1\n', expectedOutput: '1' },
      { id: 'h-2', name: 'Hidden 2', stdin: '10\n', expectedOutput: '89' },
    ],
  },

  // 6 (Reverse coding 1)
  makeStd(
    'reverse-parity-transform',
    'Reverse Coding: Secret Transform I',
    'easy',
    ['Recursion & Math', 'Bit Manipulation'],
    'Inspect the sample input-to-output pairs carefully to deduce the hidden mathematical rule, then write a Java `Main` program that reproduces it.',
    ['1 <= n <= 10^6'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    long n = sc.nextLong();
    System.out.println(n % 2 == 0 ? n / 2 : n * 3 + 1);
  }
}`,
    [
      ['6\n', '3'],
      ['7\n', '22'],
    ],
    [
      ['10\n', '5'],
      ['15\n', '46'],
    ],
    { challengeType: 'reverse_coding' },
  ),

  // 7 (Reverse coding 2)
  makeStd(
    'reverse-digit-mirror',
    'Reverse Coding: Mirror Sum',
    'medium',
    ['Recursion & Math', 'Strings'],
    'Deduce the relationship between input integer `n` and the printed integer from the examples.',
    ['0 <= n <= 10^7'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    long n = sc.nextLong();
    long orig = n, rev = 0;
    while (n > 0) { rev = rev * 10 + n % 10; n /= 10; }
    System.out.println(orig + rev);
  }
}`,
    [
      ['12\n', '33'],
      ['145\n', '686'],
    ],
    [
      ['100\n', '101'],
      ['98\n', '187'],
    ],
    { challengeType: 'reverse_coding' },
  ),

  // 8 (Reverse coding 3)
  makeStd(
    'reverse-ascii-shift',
    'Reverse Coding: Cipher Shift',
    'easy',
    ['Strings', 'Bit Manipulation'],
    'Observe how the input word transforms into the output string and replicate the cipher.',
    ['Lowercase letters a-z only'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    String s = sc.next();
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < s.length(); i++) {
      sb.append((char) ('a' + (s.charAt(i) - 'a' + i + 1) % 26));
    }
    System.out.println(sb);
  }
}`,
    [
      ['aaa\n', 'bcd'],
      ['ace\n', 'beh'],
    ],
    [
      ['xyz\n', 'yab'],
      ['m\n', 'n'],
    ],
    { challengeType: 'reverse_coding' },
  ),

  // 9 (Predict output 1)
  makePredict(
    'predict-loop-trace',
    'Predict Output: Nested Break Trace',
    'easy',
    ['Arrays', 'Recursion & Math'],
    'Trace the nested loop execution in your head (or on paper) and enter the exact stdout.',
    `public class Main {
  public static void main(String[] args) {
    int total = 0;
    for (int i = 1; i <= 4; i++) {
      for (int j = 1; j <= i; j++) {
        if ((i + j) % 3 == 0) continue;
        total += j;
      }
    }
    System.out.println(total);
  }
}`,
    '14',
  ),

  // 10 (Predict output 2)
  makePredict(
    'predict-recursion-stack',
    'Predict Output: Recursive Frame Order',
    'medium',
    ['Recursion & Math'],
    'Determine the exact space-separated integers printed by this recursive call sequence.',
    `public class Main {
  static void f(int n) {
    if (n <= 0) return;
    System.out.print(n + " ");
    f(n - 2);
    System.out.print((n + 1) + " ");
  }
  public static void main(String[] args) {
    f(4);
  }
}`,
    '4 2 3 5',
  ),

  // 11 (Predict output 3)
  makePredict(
    'predict-reference-alias',
    'Predict Output: Array Reference Aliasing',
    'medium',
    ['Arrays', 'Linked Lists'],
    'Predict the printed pair when array references are reassigned vs mutated in Java.',
    `public class Main {
  static void mutate(int[] x) {
    x[1] += 10;
    x = new int[]{99, 99};
    x[0] = 0;
  }
  public static void main(String[] args) {
    int[] arr = {3, 5};
    mutate(arr);
    System.out.println(arr[0] + " " + arr[1]);
  }
}`,
    '3 15',
  ),

  // 12..52 Standard DSA & Algorithm problems across all topics
  makeStd(
    'array-prefix-sum-range',
    'Static Range Sum Queries',
    'easy',
    ['Arrays'],
    'Given `n`, array `a[0..n-1]`, and `q` queries `(l, r)`, print the inclusive sum `a[l..r]` for each query.',
    ['1 <= n, q <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    long[] pref = new long[n + 1];
    for (int i = 0; i < n; i++) pref[i + 1] = pref[i] + sc.nextLong();
    int q = sc.nextInt();
    StringBuilder out = new StringBuilder();
    for (int i = 0; i < q; i++) {
      int l = sc.nextInt(), r = sc.nextInt();
      out.append(pref[r + 1] - pref[l]).append('\\n');
    }
    System.out.print(out);
  }
}`,
    [['5\n2 4 1 3 5\n2\n0 2\n1 4\n', '7\n13']],
    [['3\n-1 5 -2\n2\n0 1\n0 2\n', '4\n2']],
  ),

  makeStd(
    'sliding-window-max-k',
    'Maximum Sum Subarray of Size K',
    'easy',
    ['Sliding Window', 'Arrays'],
    'Given `n`, `k`, and `n` integers, print the maximum sum over any contiguous window of length `k`.',
    ['1 <= k <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), k = sc.nextInt();
    long[] a = new long[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextLong();
    long win = 0;
    for (int i = 0; i < k; i++) win += a[i];
    long best = win;
    for (int i = k; i < n; i++) {
      win += a[i] - a[i - k];
      best = Math.max(best, win);
    }
    System.out.println(best);
  }
}`,
    [['6 3\n2 1 5 1 3 2\n', '9']],
    [['4 2\n-1 -2 5 -1\n', '4']],
  ),

  makeStd(
    'two-pointers-palindrome',
    'Alphanumeric Palindrome Check',
    'easy',
    ['Two Pointers', 'Strings'],
    'Given a line of text, print `YES` if alphanumeric characters read the same forward and backward (case-insensitive), else `NO`.',
    ['1 <= line.length <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    String s = sc.nextLine();
    int l = 0, r = s.length() - 1;
    while (l < r) {
      while (l < r && !Character.isLetterOrDigit(s.charAt(l))) l++;
      while (l < r && !Character.isLetterOrDigit(s.charAt(r))) r--;
      if (Character.toLowerCase(s.charAt(l)) != Character.toLowerCase(s.charAt(r))) {
        System.out.println("NO");
        return;
      }
      l++; r--;
    }
    System.out.println("YES");
  }
}`,
    [
      ['A man, a plan, a canal: Panama\n', 'YES'],
      ['race a car\n', 'NO'],
    ],
    [
      ['0P\n', 'NO'],
      [' \n', 'YES'],
    ],
  ),

  makeStd(
    'rotate-array-right',
    'Rotate Array Right by K',
    'easy',
    ['Arrays', 'Two Pointers'],
    'Given `n`, `k`, and `n` integers, print the array rotated right by `k` positions separated by spaces.',
    ['1 <= n <= 10^4', '0 <= k <= 10^9'],
    `import java.util.*;
public class Main {
  static void rev(int[] a, int l, int r) {
    while (l < r) { int t = a[l]; a[l++] = a[r]; a[r--] = t; }
  }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), k = sc.nextInt() % n;
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    rev(a, 0, n - 1); rev(a, 0, k - 1); rev(a, k, n - 1);
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < n; i++) { if (i > 0) sb.append(' '); sb.append(a[i]); }
    System.out.println(sb);
  }
}`,
    [['5 2\n1 2 3 4 5\n', '4 5 1 2 3']],
    [['3 4\n10 20 30\n', '30 10 20']],
  ),

  makeStd(
    'longest-unique-substring',
    'Longest Substring Without Repeating Characters',
    'medium',
    ['Sliding Window', 'Strings', 'Hashing'],
    'Given a single-line string, print the length of its longest substring containing all distinct characters.',
    ['0 <= s.length <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    String s = sc.hasNextLine() ? sc.nextLine() : "";
    int[] last = new int[256];
    Arrays.fill(last, -1);
    int best = 0, l = 0;
    for (int r = 0; r < s.length(); r++) {
      char c = s.charAt(r);
      l = Math.max(l, last[c] + 1);
      last[c] = r;
      best = Math.max(best, r - l + 1);
    }
    System.out.println(best);
  }
}`,
    [
      ['abcabcbb\n', '3'],
      ['bbbbb\n', '1'],
    ],
    [
      ['pwwkew\n', '3'],
      ['abcdef\n', '6'],
    ],
  ),

  makeStd(
    'anagram-group-count',
    'Group Anagrams Buckets',
    'medium',
    ['Hashing', 'Strings'],
    'Given `n` and `n` lowercase strings, print the number of distinct anagram groups.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    Set<String> groups = new HashSet<>();
    for (int i = 0; i < n; i++) {
      char[] c = sc.next().toCharArray();
      Arrays.sort(c);
      groups.add(new String(c));
    }
    System.out.println(groups.size());
  }
}`,
    [['6\neat tea tan ate nat bat\n', '3']],
    [['3\nabc bca cab\n', '1']],
  ),

  makeStd(
    'next-greater-element',
    'Next Greater Element Right',
    'medium',
    ['Stacks & Queues', 'Arrays'],
    'For each element in array `a[0..n-1]`, print the nearest element strictly to its right that is strictly greater, or `-1`.',
    ['1 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] a = new int[n], ans = new int[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    Arrays.fill(ans, -1);
    Deque<Integer> st = new ArrayDeque<>();
    for (int i = 0; i < n; i++) {
      while (!st.isEmpty() && a[st.peek()] < a[i]) ans[st.pop()] = a[i];
      st.push(i);
    }
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < n; i++) { if (i > 0) sb.append(' '); sb.append(ans[i]); }
    System.out.println(sb);
  }
}`,
    [['4\n4 5 2 25\n', '5 25 25 -1']],
    [['3\n3 2 1\n', '-1 -1 -1']],
  ),

  makeStd(
    'min-stack-queries',
    'Min Stack Operations',
    'medium',
    ['Stacks & Queues'],
    'Process `q` operations (`PUSH x`, `POP`, `MIN`). Print the current minimum on each `MIN` command.',
    ['1 <= q <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int q = sc.nextInt();
    Deque<Integer> vals = new ArrayDeque<>(), mins = new ArrayDeque<>();
    StringBuilder out = new StringBuilder();
    for (int i = 0; i < q; i++) {
      String op = sc.next();
      if (op.equals("PUSH")) {
        int x = sc.nextInt();
        vals.push(x);
        mins.push(mins.isEmpty() ? x : Math.min(x, mins.peek()));
      } else if (op.equals("POP")) {
        vals.pop(); mins.pop();
      } else {
        out.append(mins.peek()).append('\\n');
      }
    }
    System.out.print(out);
  }
}`,
    [['5\nPUSH 5\nPUSH 2\nMIN\nPOP\nMIN\n', '2\n5']],
    [['4\nPUSH 3\nPUSH 3\nPOP\nMIN\n', '3']],
  ),

  makeStd(
    'reverse-linked-list-sim',
    'Reverse Singly Linked List',
    'easy',
    ['Linked Lists'],
    'Read `n` values into a custom singly linked `Node` list, reverse the pointers iteratively, and print the values.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  static class Node { int val; Node next; Node(int v){ val = v; } }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    Node head = null, tail = null;
    for (int i = 0; i < n; i++) {
      Node cur = new Node(sc.nextInt());
      if (head == null) head = tail = cur;
      else { tail.next = cur; tail = cur; }
    }
    Node prev = null, cur = head;
    while (cur != null) { Node nxt = cur.next; cur.next = prev; prev = cur; cur = nxt; }
    StringBuilder sb = new StringBuilder();
    for (Node p = prev; p != null; p = p.next) {
      if (sb.length() > 0) sb.append(' ');
      sb.append(p.val);
    }
    System.out.println(sb);
  }
}`,
    [['4\n1 2 3 4\n', '4 3 2 1']],
    [['1\n42\n', '42']],
  ),

  makeStd(
    'merge-two-sorted-lists',
    'Merge Two Sorted Linked Lists',
    'easy',
    ['Linked Lists', 'Two Pointers'],
    'Given sizes `n` and `m` followed by two sorted lists, merge them into one sorted sequence.',
    ['0 <= n, m <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), m = sc.nextInt();
    int[] a = new int[n], b = new int[m];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    for (int i = 0; i < m; i++) b[i] = sc.nextInt();
    int i = 0, j = 0;
    StringBuilder sb = new StringBuilder();
    while (i < n || j < m) {
      int v = (j >= m || (i < n && a[i] <= b[j])) ? a[i++] : b[j++];
      if (sb.length() > 0) sb.append(' ');
      sb.append(v);
    }
    System.out.println(sb);
  }
}`,
    [['3 3\n1 3 5\n2 4 6\n', '1 2 3 4 5 6']],
    [['2 2\n1 2\n3 4\n', '1 2 3 4']],
  ),

  makeStd(
    'bst-level-order-sum',
    'Binary Tree Level Order Sums',
    'medium',
    ['Trees', 'Stacks & Queues'],
    'Insert `n` keys sequentially into a Binary Search Tree, then print the sum of node values at each level.',
    ['1 <= n <= 10^3'],
    `import java.util.*;
public class Main {
  static class Node { int v; Node l, r; Node(int v){ this.v = v; } }
  static Node insert(Node root, int x) {
    if (root == null) return new Node(x);
    if (x < root.v) root.l = insert(root.l, x);
    else root.r = insert(root.r, x);
    return root;
  }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    Node root = null;
    for (int i = 0; i < n; i++) root = insert(root, sc.nextInt());
    Queue<Node> q = new ArrayDeque<>();
    if (root != null) q.add(root);
    StringBuilder sb = new StringBuilder();
    while (!q.isEmpty()) {
      int sz = q.size();
      long sum = 0;
      for (int i = 0; i < sz; i++) {
        Node cur = q.poll();
        sum += cur.v;
        if (cur.l != null) q.add(cur.l);
        if (cur.r != null) q.add(cur.r);
      }
      if (sb.length() > 0) sb.append(' ');
      sb.append(sum);
    }
    System.out.println(sb);
  }
}`,
    [['5\n5 3 8 1 4\n', '5 11 5']],
    [['3\n2 1 3\n', '2 4']],
  ),

  makeStd(
    'tree-diameter-edges',
    'Tree Diameter in Edges',
    'medium',
    ['Trees', 'Graphs'],
    'Given an undirected tree of `n` vertices (`0..n-1`) and `n-1` edges, print its diameter length in edges.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  static int[] bfs(int start, List<List<Integer>> g) {
    int n = g.size();
    int[] d = new int[n];
    Arrays.fill(d, -1);
    Queue<Integer> q = new ArrayDeque<>();
    q.add(start); d[start] = 0;
    int far = start;
    while (!q.isEmpty()) {
      int u = q.poll();
      if (d[u] > d[far]) far = u;
      for (int v : g.get(u)) if (d[v] == -1) { d[v] = d[u] + 1; q.add(v); }
    }
    return new int[]{far, d[far]};
  }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    List<List<Integer>> g = new ArrayList<>();
    for (int i = 0; i < n; i++) g.add(new ArrayList<>());
    for (int i = 0; i < n - 1; i++) {
      int u = sc.nextInt(), v = sc.nextInt();
      g.get(u).add(v); g.get(v).add(u);
    }
    int far = bfs(0, g)[0];
    System.out.println(bfs(far, g)[1]);
  }
}`,
    [['4\n0 1\n1 2\n1 3\n', '2']],
    [['5\n0 1\n1 2\n2 3\n3 4\n', '4']],
  ),

  makeStd(
    'graph-shortest-bfs',
    'Unweighted Shortest Path BFS',
    'medium',
    ['Graphs', 'Stacks & Queues'],
    'Given `n` nodes (`0..n-1`), `m` undirected edges, `src`, and `dst`, print shortest edge distance or `-1`.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), m = sc.nextInt();
    List<List<Integer>> g = new ArrayList<>();
    for (int i = 0; i < n; i++) g.add(new ArrayList<>());
    for (int i = 0; i < m; i++) {
      int u = sc.nextInt(), v = sc.nextInt();
      g.get(u).add(v); g.get(v).add(u);
    }
    int src = sc.nextInt(), dst = sc.nextInt();
    int[] d = new int[n];
    Arrays.fill(d, -1);
    Queue<Integer> q = new ArrayDeque<>();
    d[src] = 0; q.add(src);
    while (!q.isEmpty()) {
      int u = q.poll();
      for (int v : g.get(u)) if (d[v] == -1) { d[v] = d[u] + 1; q.add(v); }
    }
    System.out.println(d[dst]);
  }
}`,
    [['4 4\n0 1\n1 2\n0 3\n3 2\n0 2\n', '2']],
    [['4 2\n0 1\n2 3\n0 3\n', '-1']],
  ),

  makeStd(
    'dijkstra-shortest-path',
    'Weighted Shortest Path (Dijkstra)',
    'hard',
    ['Graphs', 'Greedy'],
    'Given `n` vertices, `m` directed weighted edges `(u, v, w)`, print shortest distance from vertex `0` to `n-1` or `-1`.',
    ['1 <= n <= 10^4', 'w >= 0'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), m = sc.nextInt();
    List<List<int[]>> g = new ArrayList<>();
    for (int i = 0; i < n; i++) g.add(new ArrayList<>());
    for (int i = 0; i < m; i++) g.get(sc.nextInt()).add(new int[]{sc.nextInt(), sc.nextInt()});
    long[] dist = new long[n];
    Arrays.fill(dist, Long.MAX_VALUE);
    dist[0] = 0;
    PriorityQueue<long[]> pq = new PriorityQueue<>(Comparator.comparingLong(a -> a[0]));
    pq.add(new long[]{0, 0});
    while (!pq.isEmpty()) {
      long[] top = pq.poll();
      int u = (int) top[1];
      if (top[0] != dist[u]) continue;
      for (int[] e : g.get(u)) {
        if (dist[u] + e[1] < dist[e[0]]) {
          dist[e[0]] = dist[u] + e[1];
          pq.add(new long[]{dist[e[0]], e[0]});
        }
      }
    }
    System.out.println(dist[n - 1] == Long.MAX_VALUE ? -1 : dist[n - 1]);
  }
}`,
    [['4 4\n0 1 4\n0 2 1\n2 1 2\n1 3 1\n', '4']],
    [['3 1\n0 1 5\n', '-1']],
  ),

  makeStd(
    'topological-cycle-check',
    'Course Schedule Cycle Detection',
    'medium',
    ['Graphs', 'Stacks & Queues'],
    'Given `n` courses and `m` prerequisite edges `a b` (`b` must come before `a`), print `YES` if all courses can be finished, else `NO`.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), m = sc.nextInt();
    List<List<Integer>> g = new ArrayList<>();
    for (int i = 0; i < n; i++) g.add(new ArrayList<>());
    int[] indeg = new int[n];
    for (int i = 0; i < m; i++) {
      int a = sc.nextInt(), b = sc.nextInt();
      g.get(b).add(a);
      indeg[a]++;
    }
    Queue<Integer> q = new ArrayDeque<>();
    for (int i = 0; i < n; i++) if (indeg[i] == 0) q.add(i);
    int vis = 0;
    while (!q.isEmpty()) {
      int u = q.poll();
      vis++;
      for (int v : g.get(u)) if (--indeg[v] == 0) q.add(v);
    }
    System.out.println(vis == n ? "YES" : "NO");
  }
}`,
    [
      ['2 1\n1 0\n', 'YES'],
      ['2 2\n1 0\n0 1\n', 'NO'],
    ],
    [['4 3\n1 0\n2 1\n3 2\n', 'YES']],
  ),

  makeStd(
    'dsu-connected-components',
    'Disjoint Set Union Components',
    'medium',
    ['Graphs'],
    'Given `n` nodes and `m` edges, print the number of connected components using DSU with path compression.',
    ['1 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  static int find(int[] p, int x) { return p[x] == x ? x : (p[x] = find(p, p[x])); }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), m = sc.nextInt();
    int[] p = new int[n];
    for (int i = 0; i < n; i++) p[i] = i;
    int comps = n;
    for (int i = 0; i < m; i++) {
      int a = find(p, sc.nextInt()), b = find(p, sc.nextInt());
      if (a != b) { p[a] = b; comps--; }
    }
    System.out.println(comps);
  }
}`,
    [['5 3\n0 1\n1 2\n3 4\n', '2']],
    [['4 0\n', '4']],
  ),

  makeStd(
    'knapsack-01-max',
    '0/1 Knapsack Maximum Value',
    'medium',
    ['Dynamic Programming'],
    'Given item count `n`, capacity `W`, weights `w[i]` and values `v[i]`, print the maximum value achievable.',
    ['1 <= n <= 200', '1 <= W <= 5000'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), W = sc.nextInt();
    int[] dp = new int[W + 1];
    int[] w = new int[n], v = new int[n];
    for (int i = 0; i < n; i++) w[i] = sc.nextInt();
    for (int i = 0; i < n; i++) v[i] = sc.nextInt();
    for (int i = 0; i < n; i++) {
      for (int c = W; c >= w[i]; c--) dp[c] = Math.max(dp[c], dp[c - w[i]] + v[i]);
    }
    System.out.println(dp[W]);
  }
}`,
    [['3 4\n1 2 3\n15 20 30\n', '50']],
    [['2 3\n4 5\n10 20\n', '0']],
  ),

  makeStd(
    'coin-change-min',
    'Coin Change Minimum Coins',
    'medium',
    ['Dynamic Programming'],
    'Given `n` coin denominations and target `amt`, print minimum coins required to form `amt`, or `-1`.',
    ['1 <= amt <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), amt = sc.nextInt();
    int[] coins = new int[n];
    for (int i = 0; i < n; i++) coins[i] = sc.nextInt();
    int[] dp = new int[amt + 1];
    Arrays.fill(dp, amt + 1);
    dp[0] = 0;
    for (int a = 1; a <= amt; a++) {
      for (int c : coins) if (a >= c) dp[a] = Math.min(dp[a], dp[a - c] + 1);
    }
    System.out.println(dp[amt] > amt ? -1 : dp[amt]);
  }
}`,
    [['3 11\n1 2 5\n', '3']],
    [['1 3\n2\n', '-1']],
  ),

  makeStd(
    'lcs-length',
    'Longest Common Subsequence Length',
    'medium',
    ['Dynamic Programming', 'Strings'],
    'Given two strings `s1` and `s2` on separate lines, print the length of their longest common subsequence.',
    ['1 <= length <= 1000'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    String a = sc.next(), b = sc.next();
    int[][] dp = new int[a.length() + 1][b.length() + 1];
    for (int i = 1; i <= a.length(); i++) {
      for (int j = 1; j <= b.length(); j++) {
        dp[i][j] = a.charAt(i - 1) == b.charAt(j - 1)
            ? dp[i - 1][j - 1] + 1
            : Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
    System.out.println(dp[a.length()][b.length()]);
  }
}`,
    [['abcde\nace\n', '3']],
    [['abc\ndef\n', '0']],
  ),

  makeStd(
    'edit-distance-levenshtein',
    'Levenshtein Edit Distance',
    'hard',
    ['Dynamic Programming', 'Strings'],
    'Compute the minimum insert/delete/replace operations to convert word `a` into word `b`.',
    ['1 <= |a|, |b| <= 500'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    String a = sc.next(), b = sc.next();
    int n = a.length(), m = b.length();
    int[][] dp = new int[n + 1][m + 1];
    for (int i = 0; i <= n; i++) dp[i][0] = i;
    for (int j = 0; j <= m; j++) dp[0][j] = j;
    for (int i = 1; i <= n; i++) {
      for (int j = 1; j <= m; j++) {
        if (a.charAt(i - 1) == b.charAt(j - 1)) dp[i][j] = dp[i - 1][j - 1];
        else dp[i][j] = 1 + Math.min(dp[i - 1][j - 1], Math.min(dp[i - 1][j], dp[i][j - 1]));
      }
    }
    System.out.println(dp[n][m]);
  }
}`,
    [['horse\nros\n', '3']],
    [['intention\nexecution\n', '5']],
  ),

  makeStd(
    'lis-nlogn',
    'Longest Increasing Subsequence',
    'medium',
    ['Dynamic Programming', 'Binary Search'],
    'Given `n` integers, print the length of the longest strictly increasing subsequence.',
    ['1 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] tails = new int[n];
    int sz = 0;
    for (int i = 0; i < n; i++) {
      int x = sc.nextInt();
      int pos = Arrays.binarySearch(tails, 0, sz, x);
      if (pos < 0) pos = -(pos + 1);
      tails[pos] = x;
      if (pos == sz) sz++;
    }
    System.out.println(sz);
  }
}`,
    [['8\n10 9 2 5 3 7 101 18\n', '4']],
    [['4\n7 7 7 7\n', '1']],
  ),

  makeStd(
    'n-queens-solutions',
    'N-Queens Solutions Count',
    'hard',
    ['Backtracking'],
    'Print the total number of distinct ways to place `N` non-attacking queens on an `N x N` chessboard.',
    ['1 <= N <= 10'],
    `import java.util.*;
public class Main {
  static int dfs(int r, int n, boolean[] col, boolean[] d1, boolean[] d2) {
    if (r == n) return 1;
    int cnt = 0;
    for (int c = 0; c < n; c++) {
      if (col[c] || d1[r - c + n] || d2[r + c]) continue;
      col[c] = d1[r - c + n] = d2[r + c] = true;
      cnt += dfs(r + 1, n, col, d1, d2);
      col[c] = d1[r - c + n] = d2[r + c] = false;
    }
    return cnt;
  }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    System.out.println(dfs(0, n, new boolean[n], new boolean[2 * n], new boolean[2 * n]));
  }
}`,
    [
      ['4\n', '2'],
      ['1\n', '1'],
    ],
    [
      ['5\n', '10'],
      ['8\n', '92'],
    ],
  ),

  makeStd(
    'subset-sum-count',
    'Subset Sum Exact Count',
    'medium',
    ['Backtracking', 'Dynamic Programming'],
    'Given `n` positive integers and `target`, print how many subsets sum to `target`.',
    ['1 <= n <= 20'],
    `import java.util.*;
public class Main {
  static int solve(int[] a, int i, int rem) {
    if (rem == 0) return 1;
    if (rem < 0 || i == a.length) return 0;
    return solve(a, i + 1, rem - a[i]) + solve(a, i + 1, rem);
  }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), target = sc.nextInt();
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    System.out.println(solve(a, 0, target));
  }
}`,
    [['4 6\n1 2 3 4\n', '2']],
    [['3 5\n5 5 5\n', '3']],
  ),

  makeStd(
    'activity-selection-greedy',
    'Non-Overlapping Intervals Max Count',
    'medium',
    ['Greedy'],
    'Given `n` intervals `[start, end]`, print the maximum number of pairwise non-overlapping intervals (`end1 <= start2`).',
    ['1 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[][] iv = new int[n][2];
    for (int i = 0; i < n; i++) { iv[i][0] = sc.nextInt(); iv[i][1] = sc.nextInt(); }
    Arrays.sort(iv, Comparator.comparingInt(a -> a[1]));
    int cnt = 0, lastEnd = Integer.MIN_VALUE;
    for (int[] x : iv) {
      if (x[0] >= lastEnd) { cnt++; lastEnd = x[1]; }
    }
    System.out.println(cnt);
  }
}`,
    [['4\n1 2\n2 3\n3 4\n1 3\n', '3']],
    [['3\n1 10\n2 3\n4 5\n', '2']],
  ),

  makeStd(
    'merge-intervals-count',
    'Merge Overlapping Intervals',
    'medium',
    ['Greedy', 'Arrays'],
    'Given `n` closed intervals `[l, r]`, merge overlapping ones and print each merged `[l r]` pair sorted ascending.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[][] iv = new int[n][2];
    for (int i = 0; i < n; i++) { iv[i][0] = sc.nextInt(); iv[i][1] = sc.nextInt(); }
    Arrays.sort(iv, Comparator.comparingInt(a -> a[0]));
    List<int[]> res = new ArrayList<>();
    for (int[] x : iv) {
      if (res.isEmpty() || res.get(res.size() - 1)[1] < x[0]) res.add(x);
      else res.get(res.size() - 1)[1] = Math.max(res.get(res.size() - 1)[1], x[1]);
    }
    StringBuilder sb = new StringBuilder();
    for (int[] r : res) sb.append(r[0]).append(' ').append(r[1]).append('\\n');
    System.out.print(sb);
  }
}`,
    [['4\n1 3\n2 6\n8 10\n15 18\n', '1 6\n8 10\n15 18']],
    [['2\n1 4\n4 5\n', '1 5']],
  ),

  makeStd(
    'koko-eating-bananas',
    'Minimum Eating Speed',
    'medium',
    ['Binary Search', 'Greedy'],
    'Given `n` piles and `h` hours, print the minimum integer hourly speed `k` to eat all piles within `h` hours.',
    ['1 <= n <= 10^4', 'n <= h'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), h = sc.nextInt();
    int[] p = new int[n];
    int hi = 0;
    for (int i = 0; i < n; i++) { p[i] = sc.nextInt(); hi = Math.max(hi, p[i]); }
    int lo = 1;
    while (lo < hi) {
      int mid = lo + (hi - lo) / 2;
      long hrs = 0;
      for (int x : p) hrs += (x + mid - 1) / mid;
      if (hrs <= h) hi = mid; else lo = mid + 1;
    }
    System.out.println(lo);
  }
}`,
    [['4 8\n3 6 7 11\n', '4']],
    [['5 5\n30 11 23 4 20\n', '30']],
  ),

  makeStd(
    'bit-single-number',
    'Single Unique Number via XOR',
    'easy',
    ['Bit Manipulation', 'Arrays'],
    'Every element except one appears twice. Print the single number in O(1) auxiliary space.',
    ['1 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), x = 0;
    for (int i = 0; i < n; i++) x ^= sc.nextInt();
    System.out.println(x);
  }
}`,
    [['5\n4 1 2 1 2\n', '4']],
    [['3\n9 9 -7\n', '-7']],
  ),

  makeStd(
    'bit-count-set-bits',
    'Count Set Bits (Brian Kernighan)',
    'easy',
    ['Bit Manipulation'],
    'Given integer `n`, print the number of `1` bits in its 32-bit binary representation.',
    ['0 <= n <= 2^31 - 1'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), cnt = 0;
    while (n != 0) { n &= (n - 1); cnt++; }
    System.out.println(cnt);
  }
}`,
    [['11\n', '3']],
    [['255\n', '8']],
  ),

  makeStd(
    'matrix-spiral-traversal',
    'Spiral Matrix Print',
    'medium',
    ['Arrays', 'Two Pointers'],
    'Given `R C` and an `R x C` grid, print elements in clockwise spiral order on one line.',
    ['1 <= R, C <= 100'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int R = sc.nextInt(), C = sc.nextInt();
    int[][] m = new int[R][C];
    for (int r = 0; r < R; r++) for (int c = 0; c < C; c++) m[r][c] = sc.nextInt();
    int top = 0, bot = R - 1, left = 0, right = C - 1;
    StringBuilder sb = new StringBuilder();
    while (top <= bot && left <= right) {
      for (int c = left; c <= right; c++) sb.append(m[top][c]).append(' ');
      top++;
      for (int r = top; r <= bot; r++) sb.append(m[r][right]).append(' ');
      right--;
      if (top <= bot) { for (int c = right; c >= left; c--) sb.append(m[bot][c]).append(' '); bot--; }
      if (left <= right) { for (int r = bot; r >= top; r--) sb.append(m[r][left]).append(' '); left++; }
    }
    System.out.println(sb.toString().trim());
  }
}`,
    [['3 3\n1 2 3\n4 5 6\n7 8 9\n', '1 2 3 6 9 8 7 4 5']],
    [['2 3\n1 2 3\n4 5 6\n', '1 2 3 6 5 4']],
  ),

  makeStd(
    'matrix-rotate-90',
    'Rotate Square Matrix 90 Degrees',
    'medium',
    ['Arrays'],
    'Given `N` and an `N x N` grid, rotate it 90 degrees clockwise and print `N` rows.',
    ['1 <= N <= 100'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[][] m = new int[n][n];
    for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) m[i][j] = sc.nextInt();
    StringBuilder sb = new StringBuilder();
    for (int c = 0; c < n; c++) {
      for (int r = n - 1; r >= 0; r--) {
        if (r < n - 1) sb.append(' ');
        sb.append(m[r][c]);
      }
      sb.append('\\n');
    }
    System.out.print(sb);
  }
}`,
    [['2\n1 2\n3 4\n', '3 1\n4 2']],
    [['3\n1 2 3\n4 5 6\n7 8 9\n', '7 4 1\n8 5 2\n9 6 3']],
  ),

  makeStd(
    'trie-prefix-count',
    'Prefix Search with Trie',
    'medium',
    ['Trees', 'Strings'],
    'Insert `n` words into a Trie, then answer `q` queries: print how many inserted words start with each prefix.',
    ['1 <= n, q <= 10^3'],
    `import java.util.*;
public class Main {
  static class Trie { Trie[] next = new Trie[26]; int count; }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    Trie root = new Trie();
    for (int i = 0; i < n; i++) {
      Trie cur = root;
      for (char ch : sc.next().toCharArray()) {
        int idx = ch - 'a';
        if (cur.next[idx] == null) cur.next[idx] = new Trie();
        cur = cur.next[idx];
        cur.count++;
      }
    }
    int q = sc.nextInt();
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < q; i++) {
      Trie cur = root;
      for (char ch : sc.next().toCharArray()) {
        cur = cur == null ? null : cur.next[ch - 'a'];
      }
      sb.append(cur == null ? 0 : cur.count).append('\\n');
    }
    System.out.print(sb);
  }
}`,
    [['4\napple app ape bat\n2\nap\nba\n', '3\n1']],
    [['2\ncar cat\n1\ndog\n', '0']],
  ),

  // Additional 22 standard focused algorithmic challenges (31..52)
  makeStd(
    'second-largest-distinct',
    'Second Largest Distinct Element',
    'easy',
    ['Arrays'],
    'Print the second largest distinct integer in array `a[0..n-1]`, or `-1` if fewer than 2 distinct values exist.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    Integer first = null, second = null;
    for (int i = 0; i < n; i++) {
      int x = sc.nextInt();
      if (first == null || x > first) { if (first != null) second = first; first = x; }
      else if (x < first && (second == null || x > second)) second = x;
    }
    System.out.println(second == null ? -1 : second);
  }
}`,
    [['5\n12 35 1 10 34\n', '34']],
    [['3\n5 5 5\n', '-1']],
  ),

  makeStd(
    'move-zeroes-stable',
    'Move Zeroes to End (Stable)',
    'easy',
    ['Two Pointers', 'Arrays'],
    'Move all `0` values to the right end while preserving the relative order of non-zero elements.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] a = new int[n];
    int w = 0;
    for (int i = 0; i < n; i++) {
      int x = sc.nextInt();
      if (x != 0) a[w++] = x;
    }
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < n; i++) { if (i > 0) sb.append(' '); sb.append(a[i]); }
    System.out.println(sb);
  }
}`,
    [['5\n0 1 0 3 12\n', '1 3 12 0 0']],
    [['2\n0 0\n', '0 0']],
  ),

  makeStd(
    'subarray-sum-equals-k',
    'Subarray Sum Equals K Count',
    'medium',
    ['Hashing', 'Arrays'],
    'Count total contiguous subarrays whose sum equals `k`.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(); long k = sc.nextLong();
    Map<Long, Integer> freq = new HashMap<>();
    freq.put(0L, 1);
    long pref = 0, ans = 0;
    for (int i = 0; i < n; i++) {
      pref += sc.nextLong();
      ans += freq.getOrDefault(pref - k, 0);
      freq.put(pref, freq.getOrDefault(pref, 0) + 1);
    }
    System.out.println(ans);
  }
}`,
    [['3 2\n1 1 1\n', '2']],
    [['4 0\n1 -1 1 -1\n', '4']],
  ),

  makeStd(
    'container-most-water',
    'Container With Most Water',
    'medium',
    ['Two Pointers', 'Greedy'],
    'Given `n` vertical heights, find the maximum area of water formed by two lines and the x-axis.',
    ['2 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] h = new int[n];
    for (int i = 0; i < n; i++) h[i] = sc.nextInt();
    int l = 0, r = n - 1, best = 0;
    while (l < r) {
      best = Math.max(best, Math.min(h[l], h[r]) * (r - l));
      if (h[l] < h[r]) l++; else r--;
    }
    System.out.println(best);
  }
}`,
    [['9\n1 8 6 2 5 4 8 3 7\n', '49']],
    [['2\n4 3\n', '3']],
  ),

  makeStd(
    'product-except-self',
    'Product of Array Except Self',
    'medium',
    ['Arrays'],
    'For each index `i`, print the product of all elements other than `a[i]` without division.',
    ['2 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] a = new int[n];
    long[] out = new long[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    long p = 1;
    for (int i = 0; i < n; i++) { out[i] = p; p *= a[i]; }
    p = 1;
    for (int i = n - 1; i >= 0; i--) { out[i] *= p; p *= a[i]; }
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < n; i++) { if (i > 0) sb.append(' '); sb.append(out[i]); }
    System.out.println(sb);
  }
}`,
    [['4\n1 2 3 4\n', '24 12 8 6']],
    [['3\n2 0 5\n', '0 10 0']],
  ),

  makeStd(
    'trapping-rain-water',
    'Trapping Rain Water',
    'hard',
    ['Two Pointers', 'Stacks & Queues'],
    'Given `n` elevation bars of width 1, compute total units of rain water trapped.',
    ['1 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] h = new int[n];
    for (int i = 0; i < n; i++) h[i] = sc.nextInt();
    int l = 0, r = n - 1, lmax = 0, rmax = 0;
    long water = 0;
    while (l < r) {
      if (h[l] <= h[r]) { lmax = Math.max(lmax, h[l]); water += lmax - h[l]; l++; }
      else { rmax = Math.max(rmax, h[r]); water += rmax - h[r]; r--; }
    }
    System.out.println(water);
  }
}`,
    [['12\n0 1 0 2 1 0 1 3 2 1 2 1\n', '6']],
    [['6\n4 2 0 3 2 5\n', '9']],
  ),

  makeStd(
    'gcd-lcm-euclidean',
    'GCD and LCM Pair',
    'easy',
    ['Recursion & Math'],
    'Given positive integers `a` and `b`, print `gcd(a, b)` and `lcm(a, b)`.',
    ['1 <= a, b <= 10^9'],
    `import java.util.*;
public class Main {
  static long gcd(long a, long b) { return b == 0 ? a : gcd(b, a % b); }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    long a = sc.nextLong(), b = sc.nextLong();
    long g = gcd(a, b);
    System.out.println(g + " " + (a / g * b));
  }
}`,
    [['12 18\n', '6 36']],
    [['7 13\n', '1 91']],
  ),

  makeStd(
    'fast-modular-power',
    'Modular Exponentiation',
    'medium',
    ['Recursion & Math', 'Bit Manipulation'],
    'Compute `(a^b) mod 1000000007` using binary exponentiation.',
    ['0 <= a, b <= 10^9'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    long a = sc.nextLong(), b = sc.nextLong(), mod = 1_000_000_007L, res = 1;
    a %= mod;
    while (b > 0) {
      if ((b & 1) == 1) res = (res * a) % mod;
      a = (a * a) % mod;
      b >>= 1;
    }
    System.out.println(res);
  }
}`,
    [['2 10\n', '1024']],
    [['3 0\n', '1']],
  ),

  makeStd(
    'sieve-prime-count',
    'Count Primes Up To N',
    'easy',
    ['Recursion & Math', 'Arrays'],
    'Count all prime numbers `<= N` using the Sieve of Eratosthenes.',
    ['0 <= N <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    if (n < 2) { System.out.println(0); return; }
    boolean[] comp = new boolean[n + 1];
    int cnt = 0;
    for (int i = 2; i <= n; i++) {
      if (!comp[i]) {
        cnt++;
        if ((long) i * i <= n) for (int j = i * i; j <= n; j += i) comp[j] = true;
      }
    }
    System.out.println(cnt);
  }
}`,
    [['10\n', '4']],
    [['1\n', '0']],
  ),

  makeStd(
    'majority-element-boyer-moore',
    'Majority Element (> N/2)',
    'easy',
    ['Arrays', 'Greedy'],
    'Print the value appearing strictly more than `n/2` times using Boyer-Moore voting.',
    ['1 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), cand = 0, cnt = 0;
    for (int i = 0; i < n; i++) {
      int x = sc.nextInt();
      if (cnt == 0) cand = x;
      cnt += (x == cand ? 1 : -1);
    }
    System.out.println(cand);
  }
}`,
    [['7\n2 2 1 1 1 2 2\n', '2']],
    [['3\n3 2 3\n', '3']],
  ),

  makeStd(
    'kth-largest-heap',
    'Kth Largest Element',
    'medium',
    ['Trees', 'Arrays'],
    'Print the `k`-th largest element in an unsorted integer array.',
    ['1 <= k <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), k = sc.nextInt();
    PriorityQueue<Integer> pq = new PriorityQueue<>();
    for (int i = 0; i < n; i++) {
      pq.add(sc.nextInt());
      if (pq.size() > k) pq.poll();
    }
    System.out.println(pq.peek());
  }
}`,
    [['6 2\n3 2 1 5 6 4\n', '5']],
    [['4 1\n10 4 20 8\n', '20']],
  ),

  makeStd(
    'top-k-frequent-elements',
    'Top K Frequent Elements (Sorted Asc)',
    'medium',
    ['Hashing', 'Trees'],
    'Print the `k` most frequent elements sorted in ascending order.',
    ['1 <= k <= distinct elements'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), k = sc.nextInt();
    Map<Integer, Integer> freq = new HashMap<>();
    for (int i = 0; i < n; i++) {
      int x = sc.nextInt();
      freq.put(x, freq.getOrDefault(x, 0) + 1);
    }
    List<Integer> keys = new ArrayList<>(freq.keySet());
    keys.sort((a, b) -> freq.get(b) - freq.get(a));
    List<Integer> top = new ArrayList<>(keys.subList(0, k));
    Collections.sort(top);
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < k; i++) { if (i > 0) sb.append(' '); sb.append(top.get(i)); }
    System.out.println(sb);
  }
}`,
    [['6 2\n1 1 1 2 2 3\n', '1 2']],
    [['5 1\n9 4 9 2 9\n', '9']],
  ),

  makeStd(
    'first-unique-char-index',
    'First Non-Repeating Character Index',
    'easy',
    ['Strings', 'Hashing'],
    'Print the 0-based index of the first non-repeating character in `s`, or `-1`.',
    ['1 <= s.length <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    String s = sc.next();
    int[] cnt = new int[256];
    for (char c : s.toCharArray()) cnt[c]++;
    for (int i = 0; i < s.length(); i++) {
      if (cnt[s.charAt(i)] == 1) { System.out.println(i); return; }
    }
    System.out.println(-1);
  }
}`,
    [
      ['leetcode\n', '0'],
      ['loveleetcode\n', '2'],
    ],
    [['aabb\n', '-1']],
  ),

  makeStd(
    'reverse-words-sentence',
    'Reverse Words Order',
    'easy',
    ['Strings', 'Two Pointers'],
    'Given a line of space-separated words, trim extra spaces and print words in reverse order.',
    ['1 <= line.length <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    String[] parts = sc.nextLine().trim().split("\\\\s+");
    StringBuilder sb = new StringBuilder();
    for (int i = parts.length - 1; i >= 0; i--) {
      if (sb.length() > 0) sb.append(' ');
      sb.append(parts[i]);
    }
    System.out.println(sb);
  }
}`,
    [['  hello   world  \n', 'world hello']],
    [['the sky is blue\n', 'blue is sky the']],
  ),

  makeStd(
    'house-robber-dp',
    'House Robber Maximum Loot',
    'medium',
    ['Dynamic Programming'],
    'Given non-negative cash in adjacent houses, compute max loot without robbing two adjacent houses.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    long prev2 = 0, prev1 = 0;
    for (int i = 0; i < n; i++) {
      long cur = Math.max(prev1, prev2 + sc.nextLong());
      prev2 = prev1;
      prev1 = cur;
    }
    System.out.println(prev1);
  }
}`,
    [['4\n1 2 3 1\n', '4']],
    [['5\n2 7 9 3 1\n', '12']],
  ),

  makeStd(
    'jump-game-reachable',
    'Jump Game Reachability',
    'medium',
    ['Greedy', 'Arrays'],
    'Given `a[i]` max jump length from index `i`, print `true` if index `n-1` is reachable from `0`, else `false`.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), reach = 0;
    for (int i = 0; i < n; i++) {
      int step = sc.nextInt();
      if (i > reach) { System.out.println("false"); return; }
      reach = Math.max(reach, i + step);
    }
    System.out.println("true");
  }
}`,
    [
      ['5\n2 3 1 1 4\n', 'true'],
      ['5\n3 2 1 0 4\n', 'false'],
    ],
    [['1\n0\n', 'true']],
  ),

  makeStd(
    'lower-bound-binary-search',
    'Lower Bound Index',
    'easy',
    ['Binary Search'],
    'Given sorted array `a[0..n-1]` and `target`, print first index `i` with `a[i] >= target` (or `n`).',
    ['1 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    int target = sc.nextInt(), l = 0, r = n;
    while (l < r) {
      int m = l + (r - l) / 2;
      if (a[m] >= target) r = m; else l = m + 1;
    }
    System.out.println(l);
  }
}`,
    [['5\n1 3 5 6 8\n5\n', '2']],
    [['4\n1 2 4 6\n10\n', '4']],
  ),

  makeStd(
    'peak-element-search',
    'Find Peak Element Index',
    'medium',
    ['Binary Search'],
    'Given array `a[0..n-1]` (`a[i] != a[i+1]`), print `1` if your output index is strictly greater than its existing neighbors (output index directly).',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    int l = 0, r = n - 1;
    while (l < r) {
      int m = l + (r - l) / 2;
      if (a[m] > a[m + 1]) r = m; else l = m + 1;
    }
    System.out.println(l);
  }
}`,
    [['4\n1 2 3 1\n', '2']],
    [['3\n10 5 2\n', '0']],
  ),

  makeStd(
    'generate-balanced-parens-count',
    'Catalan Valid Parentheses Count',
    'medium',
    ['Dynamic Programming', 'Backtracking'],
    'Print the total number of distinct well-formed parentheses combinations using `n` pairs.',
    ['1 <= n <= 12'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    long[] dp = new long[n + 1];
    dp[0] = 1;
    for (int i = 1; i <= n; i++) {
      for (int j = 0; j < i; j++) dp[i] += dp[j] * dp[i - 1 - j];
    }
    System.out.println(dp[n]);
  }
}`,
    [['3\n', '5']],
    [['4\n', '14']],
  ),

  makeStd(
    'island-count-grid',
    'Number of Islands (DFS Grid)',
    'medium',
    ['Graphs'],
    'Given `R C` and an `R x C` grid of `0` (water) and `1` (land), count 4-directionally connected islands.',
    ['1 <= R, C <= 100'],
    `import java.util.*;
public class Main {
  static void dfs(char[][] g, int r, int c) {
    if (r < 0 || c < 0 || r >= g.length || c >= g[0].length || g[r][c] != '1') return;
    g[r][c] = '0';
    dfs(g, r + 1, c); dfs(g, r - 1, c); dfs(g, r, c + 1); dfs(g, r, c - 1);
  }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int R = sc.nextInt(), C = sc.nextInt();
    char[][] g = new char[R][C];
    for (int r = 0; r < R; r++) g[r] = sc.next().toCharArray();
    int cnt = 0;
    for (int r = 0; r < R; r++) for (int c = 0; c < C; c++) {
      if (g[r][c] == '1') { cnt++; dfs(g, r, c); }
    }
    System.out.println(cnt);
  }
}`,
    [['4 5\n11110\n11010\n11000\n00000\n', '1']],
    [['3 3\n101\n010\n101\n', '5']],
  ),

  makeStd(
    'sliding-window-max-deque',
    'Sliding Window Maximum Values',
    'hard',
    ['Sliding Window', 'Stacks & Queues'],
    'Given `n`, `k`, and array `a`, print the maximum inside each length-`k` window using a monotonic deque.',
    ['1 <= k <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), k = sc.nextInt();
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    Deque<Integer> dq = new ArrayDeque<>();
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < n; i++) {
      while (!dq.isEmpty() && dq.peekFirst() <= i - k) dq.pollFirst();
      while (!dq.isEmpty() && a[dq.peekLast()] <= a[i]) dq.pollLast();
      dq.addLast(i);
      if (i >= k - 1) {
        if (sb.length() > 0) sb.append(' ');
        sb.append(a[dq.peekFirst()]);
      }
    }
    System.out.println(sb);
  }
}`,
    [['8 3\n1 3 -1 -3 5 3 6 7\n', '3 3 5 5 6 7']],
    [['3 1\n4 2 9\n', '4 2 9']],
  ),

  makeStd(
    'fenwick-prefix-updates',
    'Fenwick Tree Point Update & Prefix Sum',
    'hard',
    ['Trees', 'Arrays'],
    'Maintain 1-indexed array of length `n` initialized to 0 across `q` ops: `ADD idx delta` or `SUM idx` (`1..idx`).',
    ['1 <= n, q <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), q = sc.nextInt();
    long[] bit = new long[n + 1];
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < q; i++) {
      String op = sc.next();
      if (op.equals("ADD")) {
        int idx = sc.nextInt(); long d = sc.nextLong();
        for (; idx <= n; idx += idx & -idx) bit[idx] += d;
      } else {
        int idx = sc.nextInt(); long sum = 0;
        for (; idx > 0; idx -= idx & -idx) sum += bit[idx];
        sb.append(sum).append('\\n');
      }
    }
    System.out.print(sb);
  }
}`,
    [['5 4\nADD 2 5\nADD 4 3\nSUM 3\nSUM 5\n', '5\n8']],
    [['3 3\nADD 1 10\nADD 1 -4\nSUM 3\n', '6']],
  ),

  makeStd(
    'kruskal-mst-weight',
    'Minimum Spanning Tree Total Weight',
    'hard',
    ['Graphs', 'Greedy'],
    'Given `n` vertices and `m` weighted undirected edges `(u, v, w)`, print total MST weight (connected graph).',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  static int find(int[] p, int x) { return p[x] == x ? x : (p[x] = find(p, p[x])); }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), m = sc.nextInt();
    int[][] edges = new int[m][3];
    for (int i = 0; i < m; i++) { edges[i][0] = sc.nextInt(); edges[i][1] = sc.nextInt(); edges[i][2] = sc.nextInt(); }
    Arrays.sort(edges, Comparator.comparingInt(e -> e[2]));
    int[] p = new int[n];
    for (int i = 0; i < n; i++) p[i] = i;
    long total = 0;
    for (int[] e : edges) {
      int a = find(p, e[0]), b = find(p, e[1]);
      if (a != b) { p[a] = b; total += e[2]; }
    }
    System.out.println(total);
  }
}`,
    [['4 5\n0 1 10\n0 2 6\n0 3 5\n1 3 15\n2 3 4\n', '19']],
    [['3 3\n0 1 1\n1 2 2\n0 2 5\n', '3']],
  ),

  makeStd(
    'word-search-grid',
    'Word Search on Letter Board',
    'medium',
    ['Backtracking', 'Strings'],
    'Given `R C`, `R` letter rows, and `word`, print `YES` if `word` can be traced orthogonally without reusing cells.',
    ['1 <= R, C <= 10'],
    `import java.util.*;
public class Main {
  static boolean dfs(char[][] b, String w, int r, int c, int i) {
    if (i == w.length()) return true;
    if (r < 0 || c < 0 || r >= b.length || c >= b[0].length || b[r][c] != w.charAt(i)) return false;
    char tmp = b[r][c]; b[r][c] = '#';
    boolean ok = dfs(b, w, r + 1, c, i + 1) || dfs(b, w, r - 1, c, i + 1)
        || dfs(b, w, r, c + 1, i + 1) || dfs(b, w, r, c - 1, i + 1);
    b[r][c] = tmp;
    return ok;
  }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int R = sc.nextInt(), C = sc.nextInt();
    char[][] b = new char[R][C];
    for (int r = 0; r < R; r++) b[r] = sc.next().toCharArray();
    String w = sc.next();
    for (int r = 0; r < R; r++) for (int c = 0; c < C; c++) {
      if (dfs(b, w, r, c, 0)) { System.out.println("YES"); return; }
    }
    System.out.println("NO");
  }
}`,
    [['3 4\nABCE\nSFCS\nADEE\nABCCED\n', 'YES']],
    [['2 2\nAB\nCD\nACDB\n', 'YES']],
  ),

  makeStd(
    'bit-power-of-two',
    'Power of Two Check',
    'easy',
    ['Bit Manipulation'],
    'Print `true` if positive integer `n` is an exact power of two, else `false`.',
    ['-2^31 <= n <= 2^31 - 1'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    long n = sc.nextLong();
    System.out.println(n > 0 && (n & (n - 1)) == 0);
  }
}`,
    [
      ['16\n', 'true'],
      ['18\n', 'false'],
    ],
    [
      ['1\n', 'true'],
      ['0\n', 'false'],
    ],
  ),

  makeStd(
    'factorial-trailing-zeros',
    'Factorial Trailing Zeroes',
    'medium',
    ['Recursion & Math'],
    'Print the number of trailing zeroes in `n!` without computing `n!`.',
    ['0 <= n <= 10^9'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    long n = sc.nextLong(), cnt = 0;
    while (n >= 5) { n /= 5; cnt += n; }
    System.out.println(cnt);
  }
}`,
    [['25\n', '6']],
    [['100\n', '24']],
  ),

  makeStd(
    'unique-paths-grid-dp',
    'Unique Paths in M x N Grid',
    'medium',
    ['Dynamic Programming'],
    'From `(0, 0)` moving only right or down, count distinct paths to `(M-1, N-1)`.',
    ['1 <= M, N <= 25'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int m = sc.nextInt(), n = sc.nextInt();
    long[][] dp = new long[m][n];
    for (int i = 0; i < m; i++) for (int j = 0; j < n; j++) {
      dp[i][j] = (i == 0 || j == 0) ? 1 : dp[i - 1][j] + dp[i][j - 1];
    }
    System.out.println(dp[m - 1][n - 1]);
  }
}`,
    [['3 7\n', '28']],
    [['3 2\n', '3']],
  ),

  makeStd(
    'median-sliding-priority-queue',
    'Running Stream Median',
    'hard',
    ['Trees', 'Arrays'],
    'Read `n` integers one by one and after each insertion print the floor integer of the current median.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    PriorityQueue<Integer> lo = new PriorityQueue<>(Collections.reverseOrder());
    PriorityQueue<Integer> hi = new PriorityQueue<>();
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < n; i++) {
      lo.add(sc.nextInt());
      hi.add(lo.poll());
      if (lo.size() < hi.size()) lo.add(hi.poll());
      int med = lo.size() > hi.size() ? lo.peek() : (lo.peek() + hi.peek()) / 2;
      if (sb.length() > 0) sb.append(' ');
      sb.append(med);
    }
    System.out.println(sb);
  }
}`,
    [['4\n5 15 1 3\n', '5 10 5 4']],
    [['3\n2 4 6\n', '2 3 4']],
  ),

  makeStd(
    'queue-using-two-stacks',
    'Queue Simulated via Two Stacks',
    'easy',
    ['Stacks & Queues'],
    'Support `q` ops (`ENQ x`, `DEQ`, `PEEK`), printing value on `PEEK`.',
    ['1 <= q <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int q = sc.nextInt();
    Deque<Integer> in = new ArrayDeque<>(), out = new ArrayDeque<>();
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < q; i++) {
      String op = sc.next();
      if (op.equals("ENQ")) in.push(sc.nextInt());
      else {
        if (out.isEmpty()) while (!in.isEmpty()) out.push(in.pop());
        if (op.equals("DEQ")) out.pop();
        else sb.append(out.peek()).append('\\n');
      }
    }
    System.out.print(sb);
  }
}`,
    [['5\nENQ 10\nENQ 20\nPEEK\nDEQ\nPEEK\n', '10\n20']],
    [['4\nENQ 7\nENQ 9\nDEQ\nPEEK\n', '9']],
  ),

  makeStd(
    'max-stock-profit',
    'Best Time to Buy and Sell Stock',
    'easy',
    ['Greedy', 'Arrays'],
    'Given daily stock prices `p[0..n-1]`, print max profit from at most one buy followed by one sell.',
    ['1 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), minP = Integer.MAX_VALUE, best = 0;
    for (int i = 0; i < n; i++) {
      int p = sc.nextInt();
      minP = Math.min(minP, p);
      best = Math.max(best, p - minP);
    }
    System.out.println(best);
  }
}`,
    [['6\n7 1 5 3 6 4\n', '5']],
    [['5\n7 6 4 3 1\n', '0']],
  ),

  makeStd(
    'fibonacci-memo-mod',
    'Fibonacci Modulo 10^9+7',
    'easy',
    ['Dynamic Programming', 'Recursion & Math'],
    'Print the `n`-th Fibonacci number (`F(0)=0, F(1)=1`) modulo `1000000007`.',
    ['0 <= n <= 10^5'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    if (n <= 1) { System.out.println(n); return; }
    long a = 0, b = 1, mod = 1_000_000_007L;
    for (int i = 2; i <= n; i++) { long c = (a + b) % mod; a = b; b = c; }
    System.out.println(b);
  }
}`,
    [['10\n', '55']],
    [['0\n', '0']],
  ),

  makeStd(
    'validate-bst-inorder',
    'Validate Sorted Inorder Array of BST',
    'easy',
    ['Trees'],
    'Given level-order nullable integer tokens (`null` or int) for a binary tree of size `n`, print `YES` if valid BST, else `NO`.',
    ['1 <= n <= 1000'],
    `import java.util.*;
public class Main {
  static boolean valid(String[] t, int i, long lo, long hi) {
    if (i >= t.length || t[i].equals("null")) return true;
    long v = Long.parseLong(t[i]);
    if (v <= lo || v >= hi) return false;
    return valid(t, 2 * i + 1, lo, v) && valid(t, 2 * i + 2, v, hi);
  }
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    String[] t = new String[n];
    for (int i = 0; i < n; i++) t[i] = sc.next();
    System.out.println(valid(t, 0, Long.MIN_VALUE, Long.MAX_VALUE) ? "YES" : "NO");
  }
}`,
    [
      ['3\n2 1 3\n', 'YES'],
      ['7\n5 1 4 null null 3 6\n', 'NO'],
    ],
    [['1\n42\n', 'YES']],
  ),

  makeStd(
    'bipartite-graph-check',
    'Bipartite Graph Coloring',
    'medium',
    ['Graphs'],
    'Given `n` vertices and `m` undirected edges, print `YES` if 2-colorable, else `NO`.',
    ['1 <= n <= 10^4'],
    `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt(), m = sc.nextInt();
    List<List<Integer>> g = new ArrayList<>();
    for (int i = 0; i < n; i++) g.add(new ArrayList<>());
    for (int i = 0; i < m; i++) {
      int u = sc.nextInt(), v = sc.nextInt();
      g.get(u).add(v); g.get(v).add(u);
    }
    int[] col = new int[n];
    for (int s = 0; s < n; s++) {
      if (col[s] != 0) continue;
      Queue<Integer> q = new ArrayDeque<>();
      q.add(s); col[s] = 1;
      while (!q.isEmpty()) {
        int u = q.poll();
        for (int v : g.get(u)) {
          if (col[v] == 0) { col[v] = -col[u]; q.add(v); }
          else if (col[v] == col[u]) { System.out.println("NO"); return; }
        }
      }
    }
    System.out.println("YES");
  }
}`,
    [
      ['4 4\n0 1\n1 2\n2 3\n3 0\n', 'YES'],
      ['3 3\n0 1\n1 2\n2 0\n', 'NO'],
    ],
    [['2 1\n0 1\n', 'YES']],
  ),
];

export async function ensureProblemBankSeeded(): Promise<number> {
  const existing = await ProblemModel.countDocuments();
  if (existing >= SEED_PROBLEMS.length) {
    return existing;
  }
  const ops = SEED_PROBLEMS.map((p) => ({
    updateOne: {
      filter: { slug: p.slug },
      update: {
        $setOnInsert: {
          ...p,
          timeLimitMs: p.timeLimitMs ?? 2500,
          memoryLimitMb: 128,
          isDailyChallenge: p.isDailyChallenge ?? false,
          acceptanceCount: 0,
          submissionCount: 0,
        },
      },
      upsert: true,
    },
  }));
  await ProblemModel.bulkWrite(ops, { ordered: false });
  return ProblemModel.countDocuments();
}
