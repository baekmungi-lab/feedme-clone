# 변환 API의 내부 주소 차단이 DNS 리바인딩으로 우회될 수 있다

**Symptom**: `POST /api/convert`는 호스트 이름을 한 번 DNS 조회해 내부 주소인지 검사한 뒤, `fetch`가 같은 이름을 다시 조회해 접속한다. 두 조회 결과가 다르면 검사를 통과한 뒤 내부 주소(예: `127.0.0.1`, `169.254.169.254`)로 접속할 수 있다.

**Observed evidence**: `lib/convert.ts`의 `assertPublicHost`가 `deps.lookup(host)`로 주소를 검사하고, `fetchHtml`은 검사한 IP가 아니라 `url.href`를 그대로 `fetch`에 넘긴다(브랜치 `feat/url-to-markdown`, 2026-12-16 자동 코드 리뷰에서 지적). TTL 0으로 응답을 바꾸는 공격용 DNS가 없어 실제 재현은 하지 않았다.

**Suspected cause**: 검사 시점과 접속 시점의 DNS 조회가 분리되어 있다(TOCTOU). 접속 단계에서 주소를 다시 확인하는 장치가 없다.

**What was tried**: 사설·루프백·링크로컬·CGNAT 대역과 IPv4 매핑·호환, NAT64, 6to4 IPv6 표기는 차단했고, 리다이렉트마다 다시 검사한다. 조회 결과 고정(pinning)은 하지 않았다. 스펙의 남은 위험에 "공개 배포 전에 더 봐야 한다"고 적혀 있다.

**Proposed next step**: 공개 배포 전에, 접속 시점에 실제 연결 IP를 검사하는 방식(undici `Agent`의 `connect.lookup`에서 사설 주소를 거부하거나, 검사한 IP로 접속하고 `Host`·SNI만 원래 이름으로 보내기) 중 하나를 고르고, 리바인딩을 흉내 내는 `lookup` 목으로 회귀 테스트를 추가한다.
