# 선행지표 수집기 (API 키 불필요)

Node 22.18 이상에서 실행합니다.

    npm ci
    npm test
    node src/cli.ts data        # 전체
    node src/cli.ts data us_    # id가 us_로 시작하는 지표만

프록시 뒤에서는 `NODE_USE_ENV_PROXY=1`이 필요합니다.
지표마다 `data/<id>.json`, 실행 결과는 `data/status.json`에 저장합니다. 하나라도 실패하면 종료 코드가 1입니다.

- 관세청: 정책브리핑 보도자료의 HWPX 표를 읽습니다. 받은 발표는 `data/customs-releases.json`에 남겨 다시 받지 않습니다. 월간 잠정치에는 품목별 표가 없어 1~10일, 1~20일 발표만 씁니다.
  처음에는 최근 2개월분을 받고, `CUSTOMS_MONTHS=12`처럼 늘릴 수 있습니다. 서버 연결이 자주 끊겨 재시도합니다.
  값은 월초부터의 누적액이므로 10일 값과 20일 값을 섞지 말고 같은 구간끼리만 비교해야 합니다.
- `src/indicators.ts`의 `restricted`가 있는 지표(VIX, VXN)는 약관 때문에 기본 수집에서 뺍니다.
- FRED와 프레디맥은 약관이 저장이나 자동 수집을 제한해 쓰지 않습니다.
- 값이 바뀐 지표의 파일만 고칩니다. 파일의 `fetchedAt`은 값이 마지막으로 바뀐 수집 시각이고, 마지막 실행 시각은 `status.json`에 있습니다.
- 자동 수집(`.github/workflows/collect.yml`)은 매일 오전 10시 40분(한국 시간) 이후에 돕니다. 수정 전 값은 git 이력에 남습니다. 발표일은 따로 저장하지 않습니다.
- 실패한 지표는 이전 파일을 그대로 두고 `status.json`에 오류를 적습니다.
