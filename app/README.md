# 투자 선행지표 앱

Node 22.18 이상에서 실행합니다.

    npm ci
    npm run snapshot        # ../collector/data를 읽어 public/data/snapshot.json 계산
    npm run dev             # 개발 서버
    npm test
    npm run build           # dist/ (설치 가능한 PWA)
    npm run build:preview   # dist-preview/index.html (데이터가 든 파일 하나, 설치 불가)

- `src/core/catalog.ts`: 지표 25개, 섹터, ETF 정의. 연동 전 지표에는 `pending`에 이유를 적습니다.
- `src/core/compute.ts`: 섹터 상태 계산. 앱은 계산된 스냅샷만 읽습니다.
- `src/core/words.ts`: 결론과 해설 문장 틀.
- `src/core/release-dates.ts`: 기관이 공개한 2027년 발표일. 해마다 바꿔야 합니다.
- 배포: `main`에 올라가거나 `collect` 워크플로가 끝나면 `deploy.yml`이 GitHub Pages에 올립니다.

알아둘 점

- 지난주 상태와 "n주째"는 현재 값에 지표별 평균 발표 지연을 적용해 다시 계산합니다. 수정되기 전 값은 쓰지 않습니다.
- 평소 변동 폭은 3개월 변화가 12개 이상일 때만 계산합니다.
