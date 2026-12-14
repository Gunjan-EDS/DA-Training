/**
 * Decorates the Accordion block.
 * Each authored row contains a question and an answer.
 *
 * @param {Element} block The accordion block element
 */
export default function decorate(block) {
  const rows = [...block.children];

  rows.forEach((row) => {
    const columns = [...row.children];

    if (columns.length < 2) return;

    const [question, answer] = columns;

    // Create the expandable accordion item
    const details = document.createElement('details');
    details.className = 'accordion-item';

    // Create the clickable question
    const summary = document.createElement('summary');
    summary.className = 'accordion-item-label';

    // Preserve authored question content
    summary.append(...question.childNodes);

    // Create the answer container
    const content = document.createElement('div');
    content.className = 'accordion-item-body';

    // Preserve authored answer content
    content.append(...answer.childNodes);

    details.append(summary, content);

    row.replaceWith(details);
     });
}
