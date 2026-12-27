export interface StarterExercise {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Intermediate';
  description: string;
  sampleInput: string;
  sampleOutput: string;
  starterCode: string;
}

export const STARTER_EXERCISES: StarterExercise[] = [
  {
    id: 'star-pattern-3d',
    title: 'Star Triangle (n = 4)',
    difficulty: 'Beginner',
    description:
      'First demo: step through nested loops printing "* " row by row (1, 2, 3, 4 stars = 10 total), inspect scopes, and switch seamlessly between 2D and 3D.',
    sampleInput: '',
    sampleOutput: '* \n* * \n* * * \n* * * *',
    starterCode: `public class Main {
    public static void main(String[] args) {
        int n = 4;
        for (int i = 1; i <= n; i++) {
            for (int j = 1; j <= i; j++) {
                System.out.print("* ");
            }
            System.out.println();
        }
    }
}
`,
  },
  {
    id: 'star-pattern-buggy',
    title: 'Star Triangle Buggy (j < i)',
    difficulty: 'Beginner',
    description:
      'Repeat the triangle with inner condition changed from <= to <. Notice row 1 is blank and the total is 6 stars instead of 10.',
    sampleInput: '',
    sampleOutput: '\n* \n* * \n* * * ',
    starterCode: `public class Main {
    public static void main(String[] args) {
        int n = 4;
        for (int i = 1; i <= n; i++) {
            for (int j = 1; j < i; j++) {
                System.out.print("* ");
            }
            System.out.println();
        }
    }
}
`,
  },
  {
    id: 'sandbox',
    title: 'Sum 1 to N (Sandbox)',
    difficulty: 'Beginner',
    description:
      'Read an integer N from standard input and compute the cumulative sum from 1 to N using a loop.',
    sampleInput: '5\n',
    sampleOutput: 'Sum = 15',
    starterCode: `import java.util.Scanner;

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
`,
  },
  {
    id: 'triangle',
    title: 'Star Triangle Pattern',
    difficulty: 'Beginner',
    description:
      'Use nested loops to print a right-angled triangle of stars with N rows. Observe independent outer and inner loop counters.',
    sampleInput: '4\n',
    sampleOutput: '*\n**\n***\n****',
    starterCode: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int rows = sc.hasNextInt() ? sc.nextInt() : 4;
        for (int r = 1; r <= rows; r++) {
            for (int c = 1; c <= r; c++) {
                System.out.print("*");
            }
            System.out.println();
        }
    }
}
`,
  },
  {
    id: 'factorial',
    title: 'Recursive Factorial',
    difficulty: 'Intermediate',
    description:
      'Compute N! recursively and inspect how stack frames push and unwind with each call.',
    sampleInput: '5\n',
    sampleOutput: '120',
    starterCode: `import java.util.Scanner;

public class Main {
    static int factorial(int n) {
        if (n <= 1) {
            return 1;
        }
        int sub = factorial(n - 1);
        return n * sub;
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.hasNextInt() ? sc.nextInt() : 5;
        int ans = factorial(n);
        System.out.println(ans);
    }
}
`,
  },
  {
    id: 'reverse-array',
    title: 'Two-Pointer Array Reversal',
    difficulty: 'Intermediate',
    description:
      'Reverse an integer array in-place using left and right pointer indices and temporary swaps.',
    sampleInput: '',
    sampleOutput: '5 4 3 2 1',
    starterCode: `public class Main {
    public static void main(String[] args) {
        int[] arr = {1, 2, 3, 4, 5};
        int left = 0;
        int right = arr.length - 1;
        while (left < right) {
            int temp = arr[left];
            arr[left] = arr[right];
            arr[right] = temp;
            left++;
            right--;
        }
        for (int x : arr) {
            System.out.print(x + " ");
        }
        System.out.println();
    }
}
`,
  },
  {
    id: 'bubble-sort',
    title: 'Bubble Sort (Bar Chart)',
    difficulty: 'Intermediate',
    description:
      'Sort an array using adjacent swaps and inspect comparisons, index markers (i, j), and writes in Box or D3 Bar Chart view.',
    sampleInput: '',
    sampleOutput: '1 2 4 5 8',
    starterCode: `public class Main {
    public static void main(String[] args) {
        int[] arr = {5, 1, 4, 2, 8};
        for (int i = 0; i < arr.length - 1; i++) {
            for (int j = 0; j < arr.length - i - 1; j++) {
                if (arr[j] > arr[j + 1]) {
                    int temp = arr[j];
                    arr[j] = arr[j + 1];
                    arr[j + 1] = temp;
                }
            }
        }
        for (int x : arr) System.out.print(x + " ");
        System.out.println();
    }
}
`,
  },
  {
    id: 'binary-search',
    title: 'Binary Search',
    difficulty: 'Intermediate',
    description:
      'Search a sorted array using low, mid, and high pointers with shrinking search window.',
    sampleInput: '',
    sampleOutput: 'Found at 3',
    starterCode: `public class Main {
    public static void main(String[] args) {
        int[] nums = {2, 5, 8, 12, 16, 23, 38};
        int target = 12;
        int low = 0, high = nums.length - 1;
        int found = -1;
        while (low <= high) {
            int mid = (low + high) / 2;
            if (nums[mid] == target) {
                found = mid;
                break;
            } else if (nums[mid] < target) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        System.out.println("Found at " + found);
    }
}
`,
  },
  {
    id: 'palindrome',
    title: 'Palindrome Check (Strings)',
    difficulty: 'Beginner',
    description: 'Compare characters from both ends using left and right character pointers.',
    sampleInput: '',
    sampleOutput: 'true',
    starterCode: `public class Main {
    public static void main(String[] args) {
        String s = "racecar";
        int left = 0;
        int right = s.length() - 1;
        boolean ok = true;
        while (left < right) {
            if (s.charAt(left) != s.charAt(right)) {
                ok = false;
                break;
            }
            left++;
            right--;
        }
        System.out.println(ok);
    }
}
`,
  },
  {
    id: 'matrix-transpose',
    title: 'Matrix Transposition',
    difficulty: 'Intermediate',
    description: 'Transpose a 2D matrix into a new grid and inspect row/column focus.',
    sampleInput: '',
    sampleOutput: '1 4\n2 5\n3 6',
    starterCode: `public class Main {
    public static void main(String[] args) {
        int[][] mat = {{1, 2, 3}, {4, 5, 6}};
        int[][] trans = new int[3][2];
        for (int r = 0; r < 2; r++) {
            for (int c = 0; c < 3; c++) {
                trans[c][r] = mat[r][c];
            }
        }
        for (int r = 0; r < 3; r++) {
            System.out.println(trans[r][0] + " " + trans[r][1]);
        }
    }
}
`,
  },
  {
    id: 'linked-list-reverse',
    title: 'Linked List Reversal',
    difficulty: 'Intermediate',
    description:
      'Reverse a singly linked list in-place and watch node @refId pointers flip from forward to reverse.',
    sampleInput: '',
    sampleOutput: '3 2 1',
    starterCode: `public class Main {
    static class Node {
        int val;
        Node next;
        Node(int v) { this.val = v; }
    }
    public static void main(String[] args) {
        Node head = new Node(1);
        head.next = new Node(2);
        head.next.next = new Node(3);
        Node prev = null, curr = head;
        while (curr != null) {
            Node nxt = curr.next;
            curr.next = prev;
            prev = curr;
            curr = nxt;
        }
        head = prev;
        for (Node p = head; p != null; p = p.next) {
            System.out.print(p.val + " ");
        }
        System.out.println();
    }
}
`,
  },
  {
    id: 'collections-demo',
    title: 'Stack, Queue & HashMap',
    difficulty: 'Beginner',
    description: 'Inspect live Java Stack, Queue, ArrayList resize capacity, and HashMap entries.',
    sampleInput: '',
    sampleOutput: '20 5 99',
    starterCode: `import java.util.*;
public class Main {
    public static void main(String[] args) {
        Stack<Integer> st = new Stack<>();
        st.push(10); st.push(20);
        Queue<Integer> q = new LinkedList<>();
        q.offer(5); q.offer(8);
        HashMap<String, Integer> map = new HashMap<>();
        map.put("score", 99);
        System.out.println(st.peek() + " " + q.peek() + " " + map.get("score"));
    }
}
`,
  },
  {
    id: 'bfs-graph',
    title: 'BFS Graph Traversal',
    difficulty: 'Intermediate',
    description:
      'Traverse an undirected graph with Breadth-First Search and watch the Cytoscape graph, queue, visited array, and output synchronize at every step.',
    sampleInput: '',
    sampleOutput: '0 1 2 3',
    starterCode: `import java.util.*;
public class Main {
    public static void main(String[] args) {
        ArrayList<ArrayList<Integer>> adj = new ArrayList<>();
        for (int i = 0; i < 4; i++) adj.add(new ArrayList<>());
        adj.get(0).add(1); adj.get(1).add(0);
        adj.get(0).add(2); adj.get(2).add(0);
        adj.get(1).add(3); adj.get(3).add(1);
        boolean[] visited = new boolean[4];
        Queue<Integer> q = new LinkedList<>();
        visited[0] = true; q.offer(0);
        while (!q.isEmpty()) {
            int u = q.poll();
            System.out.print(u + " ");
            for (int v : adj.get(u)) {
                if (!visited[v]) {
                    visited[v] = true;
                    q.offer(v);
                }
            }
        }
        System.out.println();
    }
}
`,
  },
  {
    id: 'bst-tree',
    title: 'Binary Search Tree',
    difficulty: 'Intermediate',
    description:
      'Insert values into a Binary Search Tree and observe stable tree node layout and recursive calls.',
    sampleInput: '',
    sampleOutput: '5 10 15',
    starterCode: `public class Main {
    static class TreeNode {
        int val;
        TreeNode left, right;
        TreeNode(int v) { val = v; }
    }
    static TreeNode insert(TreeNode root, int val) {
        if (root == null) return new TreeNode(val);
        if (val < root.val) root.left = insert(root.left, val);
        else root.right = insert(root.right, val);
        return root;
    }
    static void inorder(TreeNode root) {
        if (root == null) return;
        inorder(root.left);
        System.out.print(root.val + " ");
        inorder(root.right);
    }
    public static void main(String[] args) {
        TreeNode root = null;
        root = insert(root, 10);
        root = insert(root, 5);
        root = insert(root, 15);
        inorder(root);
        System.out.println();
    }
}
`,
  },
  {
    id: 'fib-recursion',
    title: 'Recursive Fibonacci Call Tree',
    difficulty: 'Beginner',
    description:
      'Compute Fibonacci recursively and inspect the call tree, call stack, arguments, and return values.',
    sampleInput: '',
    sampleOutput: '3',
    starterCode: `public class Main {
    static int fib(int n) {
        if (n <= 1) return n;
        return fib(n - 1) + fib(n - 2);
    }
    public static void main(String[] args) {
        System.out.println(fib(4));
    }
}
`,
  },
  {
    id: 'knapsack-dp',
    title: '0/1 Knapsack DP',
    difficulty: 'Intermediate',
    description: 'Fill a 2D dynamic programming table for 0/1 Knapsack capacity optimization.',
    sampleInput: '',
    sampleOutput: '9',
    starterCode: `public class Main {
    public static void main(String[] args) {
        int[] wt = {1, 3, 4};
        int[] val = {1, 4, 5};
        int W = 7;
        int[][] dp = new int[wt.length + 1][W + 1];
        for (int i = 1; i <= wt.length; i++) {
            for (int w = 0; w <= W; w++) {
                dp[i][w] = dp[i - 1][w];
                if (wt[i - 1] <= w) {
                    dp[i][w] = Math.max(dp[i][w], val[i - 1] + dp[i - 1][w - wt[i - 1]]);
                }
            }
        }
        System.out.println(dp[wt.length][W]);
    }
}
`,
  },
  {
    id: 'dsu-union',
    title: 'DSU Component Merging',
    difficulty: 'Intermediate',
    description: 'Merge disjoint sets with union-find and observe component groups coalesce.',
    sampleInput: '',
    sampleOutput: 'true',
    starterCode: `public class Main {
    static int find(int[] parent, int x) {
        while (parent[x] != x) x = parent[x];
        return x;
    }
    static void union(int[] parent, int a, int b) {
        int ra = find(parent, a), rb = find(parent, b);
        if (ra != rb) parent[rb] = ra;
    }
    public static void main(String[] args) {
        int[] parent = {0, 1, 2, 3};
        union(parent, 0, 1);
        union(parent, 2, 3);
        union(parent, 1, 3);
        System.out.println(find(parent, 0) == find(parent, 3));
    }
}
`,
  },
];
