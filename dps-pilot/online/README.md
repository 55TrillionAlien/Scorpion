# 스콜피온 허수아비 성장 분석

GitHub Pages의 index.html은 이 수집기가 공개한 점수와 통계만 성장 분석에 사용한다. 구형 scorpion_dps_records 데이터는 기존 기록 탭에서만 사용한다. 서버 2011의 members.json에 있는 공개 캐릭터만 조회한다.

## 운영

- 기존 dps-pilot 환경에 추가하는 구성이다. 운영 프로젝트에는 적용이 끝났으므로 SQL을 다시 실행하지 않는다.
- setup.sql의 PROJECT_REF를 대상 프로젝트에 맞게 바꿔 적용한다. 기존 티켓 발급 테이블과 pg_net, pg_cron을 사용한다.
- index.ts는 scorpion-dps-online 함수다. verify_jwt=false이며 DB에서 2분 동안 유효한 단발성 무작위 티켓을 발급한다. 요청 인증을 통과해야 외부 자료를 읽는다.
- select scorpion_pilot.online(); 실행 후 net._http_response에서 발급된 요청 ID의 status_code와 content를 확인한다. schedule.sql은 기존 pilot 작업의 실행 대상을 전환한다. 원복 시 기존 상위 폴더 schedule.sql을 사용한다.
- backfill.sql은 이전에 공개 여부를 확인한 history 커밋만 읽는다. 온라인 점수 테이블에 이미 같은 압축 파일이 있으면 건너뛴다. 임시 작업은 완료되거나 30분이 지나면 종료된다. 진행 상황은 select result,count(*) from scorpion_pilot.online_queue group by 1; 로 확인한다.
- DB에는 멤버 공개 점수와 해당 구간 통계만 추가한다. 공개 조회 역할은 읽기만 가능하다. 멤버에서 제외되면 화면에서 빠지지만 기존에 공개된 수집 이력은 자동 삭제되지 않는다.

## 점수와 비교 기준

공개된 60초 DPS에 60을 곱하고 반올림한 환산 피해량을 사용한다. 캐릭터명, 직업, 전투력, 환산 피해량 조합이 같으면 한 점수로 센다. first_seen은 최초로 해당 점수를 확인한 원본 파일 생성 시각이며 측정 시각을 뜻하지 않는다. 장비 교체나 실제 판수는 판단할 수 없다.

동일한 생성 시각의 점수 파일과 통계 파일을 한 쌍으로 처리한다. 통계는 views 중 60초 보스 1, 전체 기간, 동일 직업의 80만 미만 통합 구간 또는 25K 구간이다. 기준 시각은 views.generatedAt을 별도로 사용한다. 같은 점수가 이어지면 가장 이른 비교 가능 자료를 유지한다. 중앙값 대비는 (개인 DPS / 구간 중앙값 - 1) × 100이다. 순위 또는 실측 성장률로 해석하지 않는다.
