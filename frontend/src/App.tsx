import { AppRouter } from './routes/router';
import { FeedbackHost } from './lib/feedback';

export default function App() {
  return (
    <>
      <AppRouter />
      <FeedbackHost />
    </>
  );
}
