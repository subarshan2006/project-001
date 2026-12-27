package com.codelens.tracer;

import com.github.javaparser.StaticJavaParser;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Recovers explicitly supported incomplete Java snippets into a temporary simulation copy
 * without inventing missing logic, expressions, or values.
 */
public final class PartialCodeRecovery {
  private static final Pattern UNFINISHED_ASSIGN_OR_OP =
      Pattern.compile("(?m)(=|\\+|\\-|\\*|/|%|&&|\\|\\|)\\s*;?\\s*$");

  public record RecoveryResult(
      boolean recovered,
      boolean canSimulate,
      String originalSource,
      String simulatedSource,
      List<String> repairs,
      String unrecoverableReason) {}

  private PartialCodeRecovery() {}

  public static RecoveryResult recover(String sourceCode, Integer upToLine) {
    if (sourceCode == null || sourceCode.isBlank()) {
      return new RecoveryResult(false, false, "", "", List.of(), "Source code is empty.");
    }

    String working = sourceCode;
    List<String> repairs = new ArrayList<>();

    if (upToLine != null && upToLine > 0) {
      String[] lines = working.split("\\R", -1);
      int limit = Math.min(upToLine, lines.length);
      StringBuilder prefix = new StringBuilder();
      for (int i = 0; i < limit; i++) {
        prefix.append(lines[i]);
        if (i < limit - 1) prefix.append('\n');
      }
      working = prefix.toString();
      repairs.add("Extracted executable prefix through line " + limit);
    }

    // Reject unfinished trailing expressions (never invent values)
    String trimmed = working.stripTrailing();
    String[] checkLines = trimmed.split("\\R");
    if (checkLines.length > 0) {
      String lastLine = checkLines[checkLines.length - 1].trim();
      if (!lastLine.isEmpty()
          && !lastLine.startsWith("//")
          && UNFINISHED_ASSIGN_OR_OP.matcher(lastLine).find()
          && !lastLine.endsWith("++")
          && !lastLine.endsWith("--")
          && !lastLine.endsWith("++;")
          && !lastLine.endsWith("--;")) {
        return new RecoveryResult(
            false,
            false,
            sourceCode,
            working,
            repairs,
            "Unfinished expression detected near '" + lastLine + "'; missing operands are never invented.");
      }
    }

    // Wrap bare statements if no class declaration exists
    if (!working.contains("class ")) {
      working =
          "public class Main {\n    public static void main(String[] args) {\n"
              + indentBlock(working, "        ")
              + "\n    }\n}\n";
      repairs.add("Wrapped standalone statements in temporary Main.main() container");
    }

    // Recover missing closing braces '}'
    int balance = computeBraceBalance(working);
    if (balance < 0) {
      return new RecoveryResult(
          false,
          false,
          sourceCode,
          working,
          repairs,
          "Extra closing brace '}' found; cannot safely recover structure.");
    }
    if (balance > 0) {
      StringBuilder sb = new StringBuilder(working);
      if (!working.endsWith("\n")) sb.append('\n');
      for (int i = 0; i < balance; i++) {
        sb.append("}\n");
      }
      working = sb.toString();
      repairs.add("Appended " + balance + " missing closing brace" + (balance > 1 ? "s '}'" : " '}'"));
    }

    // Validate syntax with JavaParser before declaring recoverable
    try {
      StaticJavaParser.parse(working);
      return new RecoveryResult(
          !repairs.isEmpty(), true, sourceCode, working, repairs, null);
    } catch (Exception parseEx) {
      return new RecoveryResult(
          false,
          false,
          sourceCode,
          working,
          repairs,
          "Incomplete syntax could not be safely recovered: " + firstLine(parseEx.getMessage()));
    }
  }

  private static int computeBraceBalance(String code) {
    int depth = 0;
    boolean inLineComment = false;
    boolean inBlockComment = false;
    boolean inString = false;
    boolean inChar = false;

    for (int i = 0; i < code.length(); i++) {
      char c = code.charAt(i);
      char next = i + 1 < code.length() ? code.charAt(i + 1) : '\0';

      if (inLineComment) {
        if (c == '\n') inLineComment = false;
        continue;
      }
      if (inBlockComment) {
        if (c == '*' && next == '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (inString) {
        if (c == '\\') {
          i++;
        } else if (c == '"') {
          inString = false;
        }
        continue;
      }
      if (inChar) {
        if (c == '\\') {
          i++;
        } else if (c == '\'') {
          inChar = false;
        }
        continue;
      }

      if (c == '/' && next == '/') {
        inLineComment = true;
        i++;
      } else if (c == '/' && next == '*') {
        inBlockComment = true;
        i++;
      } else if (c == '"') {
        inString = true;
      } else if (c == '\'') {
        inChar = true;
      } else if (c == '{') {
        depth++;
      } else if (c == '}') {
        depth--;
      }
    }
    return depth;
  }

  private static String indentBlock(String block, String indent) {
    String[] lines = block.split("\\R", -1);
    StringBuilder out = new StringBuilder();
    for (int i = 0; i < lines.length; i++) {
      out.append(indent).append(lines[i]);
      if (i < lines.length - 1) out.append('\n');
    }
    return out.toString();
  }

  private static String firstLine(String msg) {
    if (msg == null) return "parse error";
    int idx = msg.indexOf('\n');
    return idx >= 0 ? msg.substring(0, idx) : msg;
  }
}
