import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => cleanup());

// jsdom doesn't implement these; components call them for focus and scrolling
Element.prototype.scrollIntoView = function scrollIntoView() {};
window.scrollTo = () => {};
