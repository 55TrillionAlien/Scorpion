# SCORPION 온라인 허수아비 수집 검증

루드라(2011) 어둠의염화와 시크한허니의 공개된 60초 기록만 확인한다. 기존 사이트와 scorpion_dps_records에는 쓰지 않는다.

- Supabase에서 setup.sql을 새 환경에 한 번 적용한다. 프로젝트 주소를 먼저 교체한다.
- Supabase Edge Function scorpion-dps-pilot으로 index.ts를 배포한다. verify_jwt=false로 설정하며 매 요청은 DB가 발급한 2분짜리 일회용 티켓을 검증한다. 서비스 키는 함수 환경에서만 읽는다.
- SQL 편집기에서 select scorpion_pilot.run(); 실행 후 반환된 요청 번호로 net._http_response의 status_code, content, error_msg를 확인한다. 정상 응답 후 schedule.sql을 적용한다. 기존 환경에는 이미 적용되어 있다.
- 중지하려면 select cron.unschedule('scorpion-dps-pilot'); 을 실행한다.
- 과거 파일은 select scorpion_pilot.run('948d5ac8ca9ee9d456f06f6a7164e93f693042c5'); 처럼 공개 CP 저장소의 커밋 SHA를 지정한다. 자동 작업은 main의 최신 파일만 조회한다.
- select * from scorpion_pilot.scores order by earliest_source_at desc; 로 비교한다. 원본 파일 기준 시각과 실제 수집 시각을 구분한다. 실제 전투 시각은 제공되지 않아 비워 둔다. 동일 전투력과 동일 환산 피해량의 여러 시도는 한 점수로 표시된다. 랭킹에 포함되지 않은 시도는 알 수 없다.
- 점검할 때 최신 파일의 generated_at과 collected_at 및 cron.job_run_details, net._http_response를 함께 확인한다. HTTP 요청 등록만으로 수집 성공을 판단할 수 없다. 파일 내용이 동일한 경우 unchanged를 반환한다.
