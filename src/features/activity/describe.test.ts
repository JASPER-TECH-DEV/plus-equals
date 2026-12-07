import { describe as describeActivity } from './describe';

describe('activity text', () => {
  it('names notes and files', () => {
    expect(describeActivity({ id: '1', type: 'note-edited', mine: false, at: 0, detail: 'Trip' })).toBe('edited the note “Trip”');
    expect(describeActivity({ id: '2', type: 'file-added', mine: true, at: 0, detail: 'plan.pdf' })).toBe('added “plan.pdf”');
    expect(describeActivity({ id: '3', type: 'file-deleted', mine: true, at: 0 })).toBe('removed a file');
  });

  it('describes visits', () => {
    expect(describeActivity({ id: '4', type: 'opened', mine: false, at: 0 })).toBe('opened the space');
  });
});
