import app from './app.js';

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`TradePulse API listening on http://localhost:${PORT}`);
  console.log(`GraphQL ready at http://localhost:${PORT}/graphql`);
});
