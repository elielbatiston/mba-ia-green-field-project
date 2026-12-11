import {
  buildBaseHandle,
  CHANNEL_HANDLE_MAX_LENGTH,
  withRandomSuffix,
} from './channel-handle';

describe('channel handle', () => {
  it('should lowercase the email prefix and strip unsupported characters', () => {
    expect(buildBaseHandle('John.Doe+tag@x.com')).toBe('johndoetag');
    expect(buildBaseHandle('Ana_99-b@x.com')).toBe('ana_99b');
  });

  it('should truncate the base to 46 characters', () => {
    expect(buildBaseHandle(`${'a'.repeat(64)}@x.com`)).toBe('a'.repeat(46));
  });

  it('should fall back to a random user handle when nothing is left', () => {
    expect(buildBaseHandle('ñ!@x.com')).toMatch(/^user_[0-9a-f]{8}$/);
  });

  it('should append a 3-character suffix', () => {
    expect(withRandomSuffix('ana')).toMatch(/^ana_[a-z0-9]{3}$/);
  });

  it('should never exceed the maximum length', () => {
    const base = buildBaseHandle(`${'a'.repeat(200)}@x.com`);

    expect(withRandomSuffix(base)).toHaveLength(CHANNEL_HANDLE_MAX_LENGTH);
  });
});
