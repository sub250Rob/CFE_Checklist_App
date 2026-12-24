import { act, fireEvent, screen } from '@testing-library/react-native';
import type { KeyboardEvent } from 'react-native';
import { Keyboard, ScrollView, TextInput } from 'react-native';

import { scrollToRow, scrollToShow } from '../scrolling';
import { button, goTo, openApp, press, SECOND, wait, withFakeTime } from '../testing/harness';

withFakeTime();

const scrollTo = jest.mocked(ScrollView.prototype.scrollTo as jest.Mock);
const measureLayout = jest.mocked(TextInput.prototype.measureLayout as jest.Mock);
beforeEach(() => {
  scrollTo.mockClear();
  measureLayout.mockReset();
});

describe('scrollToShow', () => {
  const view = { top: 100, height: 400 };
  test.each([
    ['already in view', { top: 200, height: 56 }, null],
    ['below the bottom, or behind the keyboard', { top: 600, height: 56 }, 272],
    ['only partly in view', { top: 460, height: 56 }, 132],
    ['above the top', { top: 90, height: 56 }, 74],
    ['near the very top', { top: 5, height: 56 }, 0],
    ['taller than the view: the end, where typing happens', { top: 300, height: 500 }, 416],
  ])('%s', (_name, field, expected) => expect(scrollToShow(field, view)).toBe(expected));
});

test('a row is scrolled to about an inch below the top, never past the start', () => {
  expect(scrollToRow(900)).toBe(750);
  expect(scrollToRow(40)).toBe(0);
});

describe('the field being typed in stays above the keyboard on Android, where the page gets shorter', () => {
  /** Setup is first, so the scrolling pages in view are found by what they hold. */
  const page = () => screen.getByTestId('page');
  const layout = (height: number) => fireEvent(page(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height } } });
  const open = async () => {
    await openApp();
    await press(button('Event 38 E400'));
    await goTo('Pre-flight');
    await layout(700);
    await fireEvent.scroll(page(), { nativeEvent: { contentOffset: { x: 0, y: 1500 } } });
    // General notes: 2000 from the top of the list, so in view until the keyboard takes its share.
    measureLayout.mockImplementation((_from: unknown, found: (...at: number[]) => void) => found(0, 2000, 358, 56));
  };

  test('when the keyboard opens', async () => {
    await open();
    await fireEvent(screen.getByLabelText('General notes'), 'focus');
    expect(scrollTo).not.toHaveBeenCalled();
    await layout(350);
    expect(scrollTo.mock.calls).toEqual([[{ y: 1722 }]]);
  });

  test('when moving to another field with the keyboard already open', async () => {
    await open();
    await layout(350);
    expect(scrollTo).not.toHaveBeenCalled();
    await fireEvent(screen.getByLabelText('General notes'), 'focus');
    expect(scrollTo.mock.calls).toEqual([[{ y: 1722 }]]);
  });

  test('when a note grows as it is typed', async () => {
    await open();
    await layout(350);
    const notes = screen.getByLabelText('General notes');
    await fireEvent(notes, 'focus');
    scrollTo.mockClear();
    measureLayout.mockImplementation((_from: unknown, found: (...at: number[]) => void) => found(0, 2000, 358, 156));
    await fireEvent(notes, 'layout', { nativeEvent: { layout: { x: 0, y: 2000, width: 358, height: 156 } } });
    expect(scrollTo.mock.calls).toEqual([[{ y: 1822 }]]);
  });

  test('and nothing moves once typing is over', async () => {
    await open();
    await fireEvent(screen.getByLabelText('General notes'), 'focus');
    await fireEvent(screen.getByLabelText('General notes'), 'blur');
    await layout(350);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe('the field being typed in stays above the keyboard on an iPhone, where the keyboard covers the page', () => {
  /** The page runs from 59 to 759 on the screen. */
  const open = async () => {
    const listen = jest.spyOn(Keyboard, 'addListener');
    jest.mocked(ScrollView.prototype.measureInWindow as jest.Mock).mockImplementation((found: (...at: number[]) => void) => found(0, 59, 390, 700));
    await openApp();
    const send = (name: string, screenY: number) =>
      act(async () => {
        const event = { endCoordinates: { screenX: 0, screenY, width: 390, height: 852 - screenY } } as KeyboardEvent;
        for (const [heard, listener] of listen.mock.calls) if (heard === name) listener(event);
      });
    await press(button('Event 38 E400'));
    await goTo('Pre-flight');
    const page = screen.getByTestId('page');
    await fireEvent(page, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
    // The end of the list: General notes are in view, 200 above the bottom.
    await fireEvent.scroll(page, { nativeEvent: { contentOffset: { x: 0, y: 1500 } } });
    measureLayout.mockImplementation((_from: unknown, found: (...at: number[]) => void) => found(0, 1944, 358, 56));
    return { page, keyboardOpens: () => send('keyboardWillShow', 524), keyboardCloses: () => send('keyboardWillHide', 852) };
  };
  const focusNotes = () => fireEvent(screen.getByLabelText('General notes'), 'focus');

  test('when the keyboard opens', async () => {
    const { page, keyboardOpens } = await open();
    // Without this the iPhone stops the scroll at the old end of the page.
    expect(page.props.automaticallyAdjustKeyboardInsets).toBe(true);
    await focusNotes();
    expect(scrollTo).not.toHaveBeenCalled();
    await keyboardOpens();
    // 465 of the page is still in view: 2000 + 16 - 465.
    expect(scrollTo.mock.calls).toEqual([[{ y: 1551 }]]);
  });

  test('when moving to another field with the keyboard already open', async () => {
    const { keyboardOpens } = await open();
    await keyboardOpens();
    expect(scrollTo).not.toHaveBeenCalled();
    await focusNotes();
    expect(scrollTo.mock.calls).toEqual([[{ y: 1551 }]]);
  });

  test('and the whole page counts again once the keyboard closes', async () => {
    const { keyboardOpens, keyboardCloses } = await open();
    await keyboardOpens();
    await keyboardCloses();
    await focusNotes();
    expect(measureLayout).toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

test('D29: a refused Save scrolls to the first missing row and flashes only that one, briefly', async () => {
  await openApp();
  await press(button('Event 38 E400'));
  await goTo('Pre-flight');
  await press(screen.getByRole('checkbox', { name: /^Props/ }));
  await fireEvent(screen.getByTestId('item pre.airframe.motors'), 'layout', { nativeEvent: { layout: { x: 0, y: 400, width: 358, height: 56 } } });
  expect(screen.queryByTestId(/^flash/)).toBeNull();
  await press(button('Save'));
  expect(scrollTo.mock.calls).toEqual([[{ y: 250 }]]);
  expect(screen.getAllByTestId(/^flash/, { includeHiddenElements: true }).map((f) => f.props.testID)).toEqual(['flash pre.airframe.motors']);
  await wait(3 * SECOND);
  await act(async () => {});
  expect(screen.queryByTestId(/^flash/, { includeHiddenElements: true })).toBeNull();
  await press(button('Save'));
  expect(screen.getByTestId(/^flash/, { includeHiddenElements: true })).toBeTruthy();
});
