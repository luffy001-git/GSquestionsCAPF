import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA';
}

const blockNonEditable = (event: Event) => {
  if (!isEditableTarget(event.target)) {
    event.preventDefault();
  }
};

const clearDoubleClickSelection = (event: MouseEvent) => {
  if (!isEditableTarget(event.target)) {
    window.getSelection()?.removeAllRanges();
  }
};

document.addEventListener('copy', blockNonEditable);
document.addEventListener('cut', blockNonEditable);
document.addEventListener('selectstart', blockNonEditable);
document.addEventListener('dragstart', blockNonEditable);
document.addEventListener('dblclick', clearDoubleClickSelection);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
