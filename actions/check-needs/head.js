// check-needs head 커밋 확인: action.yml의 head step(github-script)이 require로 실행
//
// - 재실행되거나 늦게 끝난 이전 커밋의 실행 판별: 이벤트의 head 커밋과 현재 PR의 head 커밋 비교
// - 출력: current(true | false). true일 때만 comment step 실행
// - 조회 오류는 warning으로 처리: 이 step이 실패하면 conclude step까지 건너뛰어 액션 전체 실패
'use strict';

const TITLE = 'check-needs: 안내 코멘트 생략';

/**
 * @param {object} p
 * @param {object} p.github       github-script의 octokit
 * @param {object} p.context      github-script의 context
 * @param {object} p.core         @actions/core
 * @param {boolean} p.hasComment  남길 안내가 있는지 여부
 */
async function run({ github, context, core, hasComment }) {
  const pr = context.payload.pull_request;
  let current = false;
  try {
    const { data } = await github.rest.pulls.get({
      owner: context.repo.owner, repo: context.repo.repo, pull_number: pr.number,
    });
    current = data.head.sha === pr.head.sha;
    if (!current && hasComment) {
      core.warning(`이전 커밋의 실행이므로 안내 코멘트를 남기지 않았습니다. 실행한 커밋: ${pr.head.sha}, 현재 head 커밋: ${data.head.sha}`,
        { title: TITLE });
    }
  } catch (e) {
    core.warning(`현재 PR의 head 커밋을 확인하지 못해 안내 코멘트를 남기거나 지우지 않았습니다. 원인: ${e.message}`,
      { title: TITLE });
  }
  core.setOutput('current', String(current));
}

module.exports = run;
