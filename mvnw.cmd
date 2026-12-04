@echo off
setlocal

rem This is a launcher helper, not the standard Maven Wrapper.
rem Respect the caller's Java configuration and prefer the prepared local Maven.
if exist "%~dp0.tools\apache-maven-3.9.16\bin\mvn.cmd" (
  call "%~dp0.tools\apache-maven-3.9.16\bin\mvn.cmd" %*
  exit /b
)

where mvn.cmd >nul 2>nul
if errorlevel 1 (
  echo Maven 3.9+ was not found. Install Maven and Java 17, then configure PATH and JAVA_HOME.
  exit /b 1
)
call mvn.cmd %*
exit /b
