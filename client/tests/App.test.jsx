import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import App from '../src/App.jsx';

it('renders the application heading', () => {
  expect(renderToStaticMarkup(<App />)).toContain('<h1>OpsPulse</h1>');
});
