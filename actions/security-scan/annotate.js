// SARIF 발견 항목을 warning annotation으로 표시
// 업로드 권한이 없는 실행(포크 PR, Dependabot PR)에서 code scanning 업로드 대신 사용
const fs = require('fs');
const path = require('path');

// SARIF 문서 하나에서 annotation 목록 생성: 위치 정보가 없는 결과는 파일 없이 표시
function toAnnotations(tool, sarif) {
  const annotations = [];
  for (const run of sarif?.runs ?? []) {
    for (const result of run.results ?? []) {
      const ruleId = result.ruleId ?? result.rule?.id ?? 'unknown';
      const message = result.message?.text ?? ruleId;
      const physical = result.locations?.[0]?.physicalLocation;
      const properties = { title: `${tool}: ${ruleId}` };
      const file = physical?.artifactLocation?.uri;
      if (file) {
        properties.file = file;
        const region = physical.region ?? {};
        if (region.startLine) {
          properties.startLine = region.startLine;
          properties.endLine = region.endLine ?? region.startLine;
        }
      }
      annotations.push({ message, properties });
    }
  }
  return annotations;
}

// 출력 디렉터리의 SARIF 파일마다 annotation 출력, 마지막에 업로드를 건너뛴 이유와 전체 건수 notice
function run({ core, dir, tools = ['zizmor', 'poutine'] }) {
  let total = 0;
  for (const tool of tools) {
    const file = path.join(dir, `${tool}.sarif`);
    if (!fs.existsSync(file)) continue;
    const annotations = toAnnotations(tool, JSON.parse(fs.readFileSync(file, 'utf8')));
    for (const { message, properties } of annotations) core.warning(message, properties);
    total += annotations.length;
  }
  core.notice(
    `job 토큰에 code scanning 쓰기 권한이 없어 결과를 업로드하지 않았습니다. 발견 항목 ${total}건을 annotation으로 표시합니다(GitHub는 step마다 일부만 표시).`,
    { title: 'security-scan: 업로드 생략' },
  );
  return total;
}

module.exports = { toAnnotations, run };
