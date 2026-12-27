package com.codelens.tracer;

import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Enforces source-level sandbox rules for student Java programs.
 * Complements OS/container and JVM-process isolation limits.
 */
public final class SecurityPolicyGuard {
  private static final Pattern PUBLIC_CLASS_PATTERN =
      Pattern.compile("\\bpublic\\s+class\\s+([A-Za-z_][A-Za-z0-9_]*)\\b");
  private static final Pattern ANY_CLASS_PATTERN =
      Pattern.compile("\\bclass\\s+([A-Za-z_][A-Za-z0-9_]*)\\b");
  private static final Pattern PACKAGE_DECL_PATTERN =
      Pattern.compile("(?m)^\\s*package\\s+[A-Za-z0-9_.]+\\s*;");

  private static final List<Rule> FORBIDDEN_PATTERNS =
      List.of(
          new Rule(
              Pattern.compile("\\b(java\\.net\\.|java\\.net\\.http\\.|Socket|ServerSocket|DatagramSocket|HttpClient|URLConnection|InetAddress)\\b"),
              "Outbound networking APIs are disabled in CodeLens sandbox."),
          new Rule(
              Pattern.compile("\\b(ProcessBuilder|Runtime\\.getRuntime\\(\\)\\.exec|ProcessHandle)\\b"),
              "Spawning OS processes is not permitted."),
          new Rule(
              Pattern.compile("\\bSystem\\.(load|loadLibrary)\\s*\\("),
              "Loading native libraries is not permitted."),
          new Rule(
              Pattern.compile("\\b(sun\\.misc\\.Unsafe|jdk\\.internal\\.|ClassLoader)\\b"),
              "Restricted internal JVM APIs are not permitted."),
          new Rule(
              Pattern.compile("(new\\s+File|Path\\.of|Paths\\.get|FileInputStream|FileOutputStream|FileReader|FileWriter|RandomAccessFile)\\s*\\([^)]*([/\\\\]{1}|\\.\\.)"),
              "Filesystem access is restricted to relative files within the execution workspace."));

  private record Rule(Pattern pattern, String reason) {}

  private SecurityPolicyGuard() {}

  public static Optional<String> validateSource(String sourceCode) {
    if (sourceCode == null || sourceCode.isBlank()) {
      return Optional.of("Source code cannot be empty.");
    }
    if (sourceCode.length() > 102_400) {
      return Optional.of("Source code exceeds maximum allowed size (100 KB).");
    }
    if (PACKAGE_DECL_PATTERN.matcher(sourceCode).find()) {
      return Optional.of("Custom package declarations are not supported; use the default package.");
    }
    for (Rule rule : FORBIDDEN_PATTERNS) {
      if (rule.pattern().matcher(sourceCode).find()) {
        return Optional.of(rule.reason());
      }
    }
    return Optional.empty();
  }

  public static String resolveMainClassName(String sourceCode) {
    Matcher publicMatcher = PUBLIC_CLASS_PATTERN.matcher(sourceCode);
    if (publicMatcher.find()) {
      return publicMatcher.group(1);
    }
    Matcher anyMatcher = ANY_CLASS_PATTERN.matcher(sourceCode);
    if (anyMatcher.find()) {
      return anyMatcher.group(1);
    }
    return "Main";
  }
}
