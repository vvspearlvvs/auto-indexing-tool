# Google Indexing API 도구

엑셀 파일의 URL들을 Google 검색에 자동으로 인덱싱 요청하는 웹 애플리케이션입니다.

## 🚀 주요 기능

- **엑셀 파일 업로드**: A열에 있는 URL들을 자동으로 추출
- **Google Indexing API 연동**: URL들을 Google 검색에 인덱싱 요청
- **실시간 결과 확인**: 성공/실패 URL 목록과 통계 제공
- **사용자 친화적 UI**: 직관적인 웹 인터페이스

## 📋 사용법

### 1. Google 서비스 계정 설정

1. [Google Cloud Console](https://console.cloud.google.com/)에 접속
2. 새 프로젝트 생성 또는 기존 프로젝트 선택
3. **Indexing API** 활성화
4. **서비스 계정** 생성
5. 서비스 계정에 **Indexing API 권한** 부여
6. **서비스 계정 키 JSON 파일** 다운로드
   - **중요**: OAuth 2.0 클라이언트 ID는 지원하지 않습니다
   - 서비스 계정 키(Service Account Key) 형식만 사용 가능

### 2. 엑셀 파일 준비

- **시트명**: `테이블` 시트에 URL 데이터를 입력
- **컬럼명**: 첫 번째 행에 `URL` 컬럼명을 입력
- **데이터 위치**: 두 번째 행부터 URL 목록 시작
- **URL 형식**: `https://` 또는 `http://`로 시작하는 완전한 URL

예시:
```
시트명: 테이블
행1: URL | 최종크롤링 | 기타데이터...
행2: https://example.com/page1 | 2024-01-01 | ...
행3: https://example.com/page2 | 2024-01-02 | ...
행4: https://example.com/page3 | 2024-01-03 | ...
```

### 3. 웹 애플리케이션 사용

1. 개발 서버 실행: `npm run dev`
2. 브라우저에서 `http://localhost:3000` 접속
3. 엑셀 파일 업로드
4. 서비스 계정 JSON 파일 업로드
5. "인덱싱 요청 시작" 버튼 클릭
6. 실시간 진행상황 확인
7. 최종 결과 확인

## 🛠️ 기술 스택

- **Frontend**: Next.js 15, React 19, TypeScript
- **UI**: shadcn/ui, Tailwind CSS
- **API**: Google Indexing API v3
- **파일 처리**: xlsx, googleapis

## 📦 설치 및 실행

```bash
# 의존성 설치
npm install

# 개발 서버 실행
npm run dev

# 프로덕션 빌드
npm run build

# 프로덕션 서버 실행
npm start
```

## 🔧 환경 설정

### Google Cloud Console 설정

1. **Indexing API 활성화**:
   - Google Cloud Console → API 및 서비스 → 라이브러리
   - "Indexing API" 검색 후 활성화

2. **서비스 계정 생성**:
   - IAM 및 관리 → 서비스 계정
   - 새 서비스 계정 생성
   - 역할: "Indexing API 사용자" 추가

3. **키 생성**:
   - 서비스 계정 → 키 → 새 키 만들기
   - JSON 형식으로 다운로드

### 권한 설정

서비스 계정에 다음 권한이 필요합니다:
- `https://www.googleapis.com/auth/indexing`

## 📊 API 응답 형식

```json
{
  "message": "인덱싱 요청이 완료되었습니다.",
  "totalUrls": 10,
  "successCount": 8,
  "failedCount": 2,
  "successUrls": ["https://example.com/1", "https://example.com/2"],
  "failedUrls": ["https://example.com/3", "https://example.com/4"]
}
```

## ⚠️ 주의사항

- **Rate Limit**: Google Indexing API는 요청 간 100ms 대기 시간을 적용합니다
- **URL 형식**: 완전한 URL (https:// 포함)을 사용해야 합니다
- **권한**: 서비스 계정이 해당 도메인에 대한 권한이 있어야 합니다
- **일일 한도**: Google Indexing API는 일일 요청 한도가 있습니다
- **서비스 계정 키**: OAuth 2.0 클라이언트 ID는 지원하지 않습니다
- **필수 필드**: client_email과 private_key 필드가 포함된 서비스 계정 키만 사용 가능

## 🐛 문제 해결

### 일반적인 오류

1. **"OAuth 2.0 클라이언트 ID 형식은 지원하지 않습니다"**
   - 서비스 계정 키 JSON 파일을 사용해야 합니다
   - Google Cloud Console → IAM 및 관리 → 서비스 계정 → 키 → 새 키 만들기 → JSON

2. **"서비스 계정 키 형식이 올바르지 않습니다"**
   - client_email과 private_key 필드가 포함된 파일인지 확인
   - JSON 파일 형식이 올바른지 확인

3. **"엑셀 파일에서 URL을 찾을 수 없습니다"**
   - `테이블` 시트가 있는지 확인
   - 첫 번째 행에 `URL` 컬럼명이 있는지 확인
   - URL이 `https://` 또는 `http://`로 시작하는지 확인

4. **"권한 오류"**
   - 서비스 계정에 Indexing API 권한이 있는지 확인
   - 도메인 소유권 확인

## 📝 라이선스

MIT License

## 🤝 기여

버그 리포트나 기능 제안은 이슈를 통해 해주세요.
