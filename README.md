# pr-test-results

Publish test results as a pull request artifact to see failed and slow tests in place.

![Test results artifact](docs/screenshot.png)

## Usage

Generate JUnit XML in your test job, then add this action:

```yaml
permissions:
  pull-requests: write

steps:
  - run: your-test-command --junit-output-dir reports/
  - uses: r7kamura/pr-test-results@v0
    if: always()
    with:
      report-paths: reports/*.xml
```

The report appears in the pull request's Artifacts tab. It shows the counts of passed, failed, and skipped tests, and lists the slowest tests for each status. Failed tests include their failure message.

Note that pull request artifacts are a GitHub feature preview. Anyone who wants to see the Artifacts tab needs to enable pull request artifacts in their feature preview settings.

## Inputs

- `artifact-name`
  - Name of the pull request artifact. Set different names to publish separate reports, for example from unit tests and integration tests, on the same pull request.
  - Default: `test-results.html`
- `report-paths`
  - Glob or space-separated paths of JUnit XML files. Multiple files are merged into one report.
  - Required
- `limit`
  - Maximum number of tests kept for each status.
  - Default: `100`
- `token`
  - Token used to publish the artifact.
  - Default: `github.token`
