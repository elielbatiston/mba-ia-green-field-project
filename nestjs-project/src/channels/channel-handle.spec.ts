import { buildBaseHandle, withRandomSuffix } from './channel-handle';

describe('channel handle', () => {
  describe('buildBaseHandle', () => {
    it('should lowercase and strip everything outside [a-z0-9_]', () => {
      expect(buildBaseHandle('John.Doe+tag@x.com')).toBe('johndoetag');
      expect(buildBaseHandle('a_b-1@x.com')).toBe('a_b1');
    });

    it('should truncate to 46 characters', () => {
      expect(buildBaseHandle(`${'a'.repeat(64)}@x.com`)).toBe('a'.repeat(46));
    });

    it('should fall back to user_<8 hex> when nothing remains', () => {
      expect(buildBaseHandle('ñ!@x.com')).toMatch(/^user_[0-9a-f]{8}$/);
    });
  });

  describe('withRandomSuffix', () => {
    it('should append _ and 3 characters from [a-z0-9]', () => {
      expect(withRandomSuffix('ana')).toMatch(/^ana_[a-z0-9]{3}$/);
    });

    it('should never exceed 50 characters', () => {
      const base = buildBaseHandle(`${'a'.repeat(200)}@x.com`);

      expect(withRandomSuffix(base)).toHaveLength(50);
    });
  });
});
