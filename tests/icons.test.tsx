import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import type { ComponentType } from 'react';
import * as Icons from '../src/components/ui/SportIcons';
import type { IconProps } from '../src/components/ui/SportIcons';

const ICON_NAMES = [
  'RunnerIcon',
  'WalkerIcon',
  'PaceIcon',
  'DistanceIcon',
  'StopwatchIcon',
  'CaloriesIcon',
  'ElevationIcon',
  'MapFoldIcon',
  'RecordTargetIcon',
  'CheckpointFlagIcon',
  'RoutePinIcon',
  'HomeIcon',
  'CalendarIcon',
  'ProfileIcon',
  'StreakIcon',
  'TrophyIcon',
] as const;

const ICONS: [string, ComponentType<IconProps>][] = ICON_NAMES.map((name) => [
  name,
  Icons[name] as ComponentType<IconProps>,
]);

describe('SportIcons (gaya Strava 2024+: 24px grid, stroke 2px, butt cap, rounded join)', () => {
  it.each(ICONS)('%s merender SVG outline yang dekoratif dan konsisten', (_name, Icon) => {
    const { container } = render(<Icon data-testid="icon" />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg!.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg!.getAttribute('aria-hidden')).toBe('true');
    expect(svg!.getAttribute('focusable')).toBe('false');
    expect(svg!.getAttribute('fill')).toBe('none');
    expect(svg!.getAttribute('stroke')).toBe('currentColor');
    expect(svg!.getAttribute('stroke-width')).toBe('2');
    expect(svg!.getAttribute('stroke-linecap')).toBe('butt');
    expect(svg!.getAttribute('stroke-linejoin')).toBe('round');
    expect(svg!.getAttribute('data-testid')).toBe('icon');
  });

  it.each(ICONS)('%s punya varian filled yang berbeda dari outline', (_name, Icon) => {
    const outlineHtml = render(<Icon />).container.innerHTML;
    const { container } = render(<Icon filled />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg!.getAttribute('stroke-width')).toBe('2.25');
    expect(container.innerHTML).not.toBe(outlineHtml);
  });

  it('MapFoldIcon filled memakai 3 panel solid terpisah', () => {
    const { container } = render(<Icons.MapFoldIcon filled />);
    const solidPaths = Array.from(container.querySelectorAll('path')).filter(
      (p) => p.getAttribute('fill') === 'currentColor' && p.getAttribute('stroke') === 'none'
    );
    expect(solidPaths).toHaveLength(3);
  });

  it('CaloriesIcon filled memakai aturan evenodd untuk cutout lidah api', () => {
    const { container } = render(<Icons.CaloriesIcon filled />);
    const path = container.querySelector('path');
    expect(path).not.toBeNull();
    expect(path!.getAttribute('fill-rule')).toBe('evenodd');
    expect(path!.getAttribute('fill')).toBe('currentColor');
  });

  it('meneruskan className, width, height, dan atribut lain ke elemen svg', () => {
    const { container } = render(
      <Icons.MapFoldIcon className="w-5 h-5 text-accent" width={20} height={20} />
    );
    const svg = container.querySelector('svg');
    expect(svg!.getAttribute('class')).toBe('w-5 h-5 text-accent');
    expect(svg!.getAttribute('width')).toBe('20');
    expect(svg!.getAttribute('height')).toBe('20');
  });

  it('tidak membocorkan prop filled sebagai atribut DOM', () => {
    const { container } = render(<Icons.HomeIcon filled />);
    const svg = container.querySelector('svg');
    expect(svg!.hasAttribute('filled')).toBe(false);
  });
});
