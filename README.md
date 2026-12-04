# coast_guard_project1
## test
- README.md 파일은 md 파일 형식으로 약속된 특수기호를 통해 가시화된 양식을 만들 수 있음 

---

# 오목

로컬 2인 · AI 대전 · 온라인 대전(방 코드)을 지원하는 웹 오목 게임입니다.

## 구성

| 폴더 | 내용 |
|---|---|
| `shared/` | 보드, 규칙(자유룰), 게임 진행, AI, 온라인 메시지 타입. 프런트와 서버가 함께 사용 |
| `server/` | Node.js + Express + Socket.IO. 빌드된 화면 제공과 온라인 대전 방 관리 |
| `client/` | Vite + React + TypeScript 화면 |

- 승패 판정은 `shared/src/rules/`의 규칙 객체가 합니다. 새 규칙은 `Rule`을 구현해 `RULES`에 등록하면 세 모드 모두에 적용됩니다.
  - **자유룰**: 금수 없이 5목 이상이면 승리
  - **렌주룰**: 흑은 33·44·장목 금지, 정확히 5목만 승리 / 백은 제한 없음. 흑 차례에 금수 자리를 ✕로 표시
- 온라인 대전의 판정은 서버가 하며, 연결이 끊겨도 30초 안에 돌아오면 같은 자리로 복귀합니다.

## 실행

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run dev        # 서버(3000) + 화면(5173) 동시 실행 → http://localhost:5173
```

온라인 대전은 브라우저 탭을 두 개 열면 혼자서도 시험할 수 있습니다 (탭마다 다른 플레이어).

```bash
npm test           # 규칙·AI·온라인 대전 테스트
npm run typecheck  # 타입 검사
npm run build      # 배포용 빌드
npm start          # 빌드 결과 실행 → http://localhost:3000
```

## 배포 (Render)

1. 이 저장소를 GitHub에 올립니다.
2. Render에서 **New → Blueprint**를 선택하고 저장소를 연결하면 `render.yaml` 설정대로 Web Service가 만들어집니다.
3. 이후에는 push할 때마다 자동으로 다시 배포됩니다.

무료 플랜은 15분간 접속이 없으면 잠들어, 다음 첫 접속에 30초~1분이 걸립니다.
