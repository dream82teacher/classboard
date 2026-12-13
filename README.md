# 클래스보드 — 전자칠판 학급 체크리스트

초등학교 교실 전자칠판에 최적화된 터치형 학급 체크리스트 웹 애플리케이션입니다.

## GitHub Pages로 배포하기

이 저장소에는 `.github/workflows/deploy.yml` 자동 배포 워크플로우가 포함되어 있어, GitHub에 코드를 올리면 **GitHub Pages**로 바로 배포할 수 있습니다.

### 1. GitHub 저장소에 코드 올리기
1. GitHub에서 새 저장소(Repository)를 만듭니다.
2. 이 프로젝트 파일 전체를 `main`(또는 `master`) 브랜치에 푸시합니다.

### 2. GitHub Pages 설정 켜기
1. GitHub 저장소 상단의 **Settings** 탭으로 이동합니다.
2. 왼쪽 메뉴에서 **Pages**를 선택합니다.
3. **Build and deployment → Source**를 **GitHub Actions**로 변경합니다.
4. 잠시 후 **Actions** 탭의 `Deploy to GitHub Pages` 작업이 완료되면 배포된 주소(`https://<아이디>.github.io/<저장소이름>/`)로 접속할 수 있습니다.

### 3. (선택) 클라우드 동기화(Google 로그인) 사용 시 도메인 등록
오프라인·브라우저 저장(`localStorage`) 기능은 별도 설정 없이 바로 동작합니다. 여러 기기에서 Google 로그인으로 데이터를 동기화하려면 Firebase 콘솔에 배포 도메인을 추가해 주세요.
1. [Firebase Console](https://console.firebase.google.com/)에서 프로젝트 선택
2. **Authentication → Settings → 승인된 도메인(Authorized domains)** 이동
3. `<아이디>.github.io` 도메인 추가

## 로컬 실행 및 빌드

```bash
npm install
npm run dev
npm run build
```
