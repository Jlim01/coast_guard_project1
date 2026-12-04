import { createOmokServer } from './app';

const PORT = Number(process.env.PORT) || 3000;
const { httpServer } = createOmokServer();

httpServer.listen(PORT, () => {
  console.log(`오목 서버 실행 중: http://localhost:${PORT}`);
});
