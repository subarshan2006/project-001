package com.codelens.tracer;

import com.github.javaparser.StaticJavaParser;
import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.Node;
import com.github.javaparser.ast.expr.ArrayAccessExpr;
import com.github.javaparser.ast.expr.AssignExpr;
import com.github.javaparser.ast.expr.BinaryExpr;
import com.github.javaparser.ast.expr.Expression;
import com.github.javaparser.ast.expr.MethodCallExpr;
import com.github.javaparser.ast.expr.UnaryExpr;
import com.github.javaparser.ast.expr.VariableDeclarationExpr;
import com.github.javaparser.ast.stmt.BlockStmt;
import com.github.javaparser.ast.stmt.DoStmt;
import com.github.javaparser.ast.stmt.ForEachStmt;
import com.github.javaparser.ast.stmt.ForStmt;
import com.github.javaparser.ast.stmt.IfStmt;
import com.github.javaparser.ast.stmt.WhileStmt;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Indexes student Java AST constructs by line number using JavaParser so JDI runtime steps
 * can emit exact branch, loop-depth, arithmetic, array-access, and string-focus metadata
 * without fabricating state.
 */
public final class SourceAstIndex {
  public record BinaryConditionMeta(String leftExpr, String operator, String rightExpr) {}

  public record IfMeta(
      int line,
      String condition,
      int thenStart,
      int thenEnd,
      int elseStart,
      int elseEnd,
      BinaryConditionMeta conditionMeta) {}

  public record LoopMeta(
      String loopId,
      String kind,
      int line,
      int depth,
      String condition,
      int bodyStart,
      int bodyEnd,
      String updateExpr,
      String loopVarName,
      BinaryConditionMeta conditionMeta) {}

  public record ArithmeticMeta(int line, String expression, String operator, String targetVariable) {}

  public record ArrayAccessMeta(int line, String arrayVariable, String indexExpr, String secondIndexExpr) {}

  public record StringFocusMeta(int line, String stringVariable, String method, List<String> argExprs) {}

  public record BitOpMeta(int line, String expression, String operator, String targetVariable) {}

  private final Map<Integer, IfMeta> ifByLine = new HashMap<>();
  private final List<LoopMeta> loops = new ArrayList<>();
  private final Map<Integer, ArithmeticMeta> arithmeticByLine = new HashMap<>();
  private final Map<Integer, List<ArrayAccessMeta>> arrayAccessByLine = new HashMap<>();
  private final Map<Integer, List<StringFocusMeta>> stringFocusByLine = new HashMap<>();
  private final Map<Integer, BitOpMeta> bitOpByLine = new HashMap<>();

  private SourceAstIndex() {}

  public static SourceAstIndex parse(String sourceCode) {
    SourceAstIndex index = new SourceAstIndex();
    try {
      CompilationUnit cu = StaticJavaParser.parse(sourceCode);
      cu.findAll(IfStmt.class)
          .forEach(
              ifStmt -> {
                int line = ifStmt.getBegin().map(p -> p.line).orElse(-1);
                int thenStart = ifStmt.getThenStmt().getBegin().map(p -> p.line).orElse(-1);
                int thenEnd = ifStmt.getThenStmt().getEnd().map(p -> p.line).orElse(-1);
                int elseStart =
                    ifStmt.getElseStmt().flatMap(Node::getBegin).map(p -> p.line).orElse(-1);
                int elseEnd =
                    ifStmt.getElseStmt().flatMap(Node::getEnd).map(p -> p.line).orElse(-1);
                if (line > 0) {
                  index.ifByLine.put(
                      line,
                      new IfMeta(
                          line,
                          ifStmt.getCondition().toString(),
                          thenStart,
                          thenEnd,
                          elseStart,
                          elseEnd,
                          extractBinaryCondition(ifStmt.getCondition())));
                }
              });

      indexLoops(cu, index.loops);

      cu.findAll(AssignExpr.class)
          .forEach(
              assign -> {
                int line = assign.getBegin().map(p -> p.line).orElse(-1);
                if (line > 0) {
                  index.arithmeticByLine.putIfAbsent(
                      line,
                      new ArithmeticMeta(
                          line,
                          assign.toString(),
                          assign.getOperator().asString(),
                          assign.getTarget().toString()));
                  String op = assign.getOperator().asString();
                  if (op.contains("&") || op.contains("|") || op.contains("^") || op.contains("<<") || op.contains(">>")) {
                    index.bitOpByLine.putIfAbsent(
                        line,
                        new BitOpMeta(line, assign.toString(), op, assign.getTarget().toString()));
                  } else {
                    assign
                        .getValue()
                        .findAll(com.github.javaparser.ast.expr.BinaryExpr.class)
                        .forEach(
                            be -> {
                              String bop = be.getOperator().asString();
                              if ("&".equals(bop) || "|".equals(bop) || "^".equals(bop) || "<<".equals(bop) || ">>".equals(bop) || ">>>".equals(bop)) {
                                index.bitOpByLine.putIfAbsent(
                                    line,
                                    new BitOpMeta(line, assign.toString(), bop, assign.getTarget().toString()));
                              }
                            });
                  }
                }
              });

      cu.findAll(UnaryExpr.class)
          .forEach(
              unary -> {
                int line = unary.getBegin().map(p -> p.line).orElse(-1);
                if (line > 0 && !index.arithmeticByLine.containsKey(line)) {
                  index.arithmeticByLine.put(
                      line,
                      new ArithmeticMeta(
                          line,
                          unary.toString(),
                          unary.getOperator().asString(),
                          unary.getExpression().toString()));
                }
              });

      cu.findAll(ArrayAccessExpr.class)
          .forEach(
              access -> {
                int line = access.getBegin().map(p -> p.line).orElse(-1);
                if (line <= 0) return;
                // Handle 2D matrix[r][c] cleanly vs 1D arr[i]
                if (access.getParentNode().orElse(null) instanceof ArrayAccessExpr) {
                  return;
                }
                if (access.getName() instanceof ArrayAccessExpr inner) {
                  index.arrayAccessByLine
                      .computeIfAbsent(line, k -> new ArrayList<>())
                      .add(
                          new ArrayAccessMeta(
                              line,
                              inner.getName().toString(),
                              inner.getIndex().toString(),
                              access.getIndex().toString()));
                } else {
                  index.arrayAccessByLine
                      .computeIfAbsent(line, k -> new ArrayList<>())
                      .add(
                          new ArrayAccessMeta(
                              line, access.getName().toString(), access.getIndex().toString(), null));
                }
              });

      cu.findAll(MethodCallExpr.class)
          .forEach(
              call -> {
                String method = call.getNameAsString();
                if (!"charAt".equals(method) && !"substring".equals(method)) return;
                int line = call.getBegin().map(p -> p.line).orElse(-1);
                if (line <= 0 || call.getScope().isEmpty()) return;
                String target = call.getScope().get().toString();
                List<String> args = call.getArguments().stream().map(Object::toString).toList();
                index.stringFocusByLine
                    .computeIfAbsent(line, k -> new ArrayList<>())
                    .add(new StringFocusMeta(line, target, method, args));
              });
    } catch (Exception ignored) {
    }
    return index;
  }

  private static void indexLoops(CompilationUnit cu, List<LoopMeta> out) {
    List<Node> loopNodes = new ArrayList<>();
    loopNodes.addAll(cu.findAll(ForStmt.class));
    loopNodes.addAll(cu.findAll(WhileStmt.class));
    loopNodes.addAll(cu.findAll(DoStmt.class));
    loopNodes.addAll(cu.findAll(ForEachStmt.class));

    for (Node node : loopNodes) {
      int depth = 1;
      Node parent = node.getParentNode().orElse(null);
      while (parent != null) {
        if (parent instanceof ForStmt
            || parent instanceof WhileStmt
            || parent instanceof DoStmt
            || parent instanceof ForEachStmt) {
          depth++;
        }
        parent = parent.getParentNode().orElse(null);
      }

      int line = node.getBegin().map(p -> p.line).orElse(-1);
      int end = node.getEnd().map(p -> p.line).orElse(-1);
      if (line <= 0) continue;

      if (node instanceof ForStmt fs) {
        int bStart = resolveBodyStartLine(fs.getBody(), line);
        int bEnd = fs.getBody().getEnd().map(p -> p.line).orElse(end);
        String cond = fs.getCompare().map(Object::toString).orElse("true");
        BinaryConditionMeta condMeta =
            fs.getCompare().map(SourceAstIndex::extractBinaryCondition).orElse(null);
        String updateExpr =
            fs.getUpdate().isEmpty() ? null : fs.getUpdate().get(0).toString();
        String loopVar = extractLoopVarName(fs, updateExpr);
        out.add(
            new LoopMeta(
                "loop-for-L" + line,
                "for",
                line,
                depth,
                cond,
                bStart,
                bEnd,
                updateExpr,
                loopVar,
                condMeta));
      } else if (node instanceof WhileStmt ws) {
        int bStart = resolveBodyStartLine(ws.getBody(), line);
        int bEnd = ws.getBody().getEnd().map(p -> p.line).orElse(end);
        out.add(
            new LoopMeta(
                "loop-while-L" + line,
                "while",
                line,
                depth,
                ws.getCondition().toString(),
                bStart,
                bEnd,
                null,
                null,
                extractBinaryCondition(ws.getCondition())));
      } else if (node instanceof DoStmt ds) {
        int bStart = resolveBodyStartLine(ds.getBody(), line);
        int bEnd = ds.getBody().getEnd().map(p -> p.line).orElse(end);
        out.add(
            new LoopMeta(
                "loop-do-L" + line,
                "do-while",
                line,
                depth,
                ds.getCondition().toString(),
                bStart,
                bEnd,
                null,
                null,
                extractBinaryCondition(ds.getCondition())));
      } else if (node instanceof ForEachStmt fes) {
        int bStart = resolveBodyStartLine(fes.getBody(), line);
        int bEnd = fes.getBody().getEnd().map(p -> p.line).orElse(end);
        out.add(
            new LoopMeta(
                "loop-foreach-L" + line,
                "enhanced-for",
                line,
                depth,
                fes.getVariable() + " : " + fes.getIterable(),
                bStart,
                bEnd,
                null,
                fes.getVariable().getVariables().isEmpty()
                    ? null
                    : fes.getVariable().getVariables().get(0).getNameAsString(),
                null));
      }
    }
  }

  private static int resolveBodyStartLine(com.github.javaparser.ast.stmt.Statement body, int headerLine) {
    if (body instanceof BlockStmt bs && !bs.getStatements().isEmpty()) {
      return bs.getStatements().get(0).getBegin().map(p -> p.line).orElse(headerLine);
    }
    return body.getBegin().map(p -> p.line).orElse(headerLine);
  }

  private static String extractLoopVarName(ForStmt fs, String updateExpr) {
    if (!fs.getInitialization().isEmpty()
        && fs.getInitialization().get(0) instanceof VariableDeclarationExpr vde
        && !vde.getVariables().isEmpty()) {
      return vde.getVariables().get(0).getNameAsString();
    }
    if (updateExpr != null) {
      var m =
          java.util.regex.Pattern.compile("([A-Za-z_][A-Za-z0-9_]*)").matcher(updateExpr);
      if (m.find()) {
        return m.group(1);
      }
    }
    return null;
  }

  private static BinaryConditionMeta extractBinaryCondition(Expression expr) {
    if (expr instanceof BinaryExpr be) {
      String op = be.getOperator().asString();
      if ("<=".equals(op)
          || "<".equals(op)
          || ">=".equals(op)
          || ">".equals(op)
          || "==".equals(op)
          || "!=".equals(op)) {
        return new BinaryConditionMeta(be.getLeft().toString(), op, be.getRight().toString());
      }
    }
    return null;
  }

  public IfMeta getIfAtLine(int line) {
    return ifByLine.get(line);
  }

  public List<LoopMeta> getLoops() {
    return loops;
  }

  public ArithmeticMeta getArithmeticAtLine(int line) {
    return arithmeticByLine.get(line);
  }

  public List<ArrayAccessMeta> getArrayAccessesAtLine(int line) {
    return arrayAccessByLine.getOrDefault(line, List.of());
  }

  public List<StringFocusMeta> getStringFocusesAtLine(int line) {
    return stringFocusByLine.getOrDefault(line, List.of());
  }

  public BitOpMeta getBitOpAtLine(int line) {
    return bitOpByLine.get(line);
  }
}
