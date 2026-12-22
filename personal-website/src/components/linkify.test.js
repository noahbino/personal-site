import linkify from './linkify';

test.each([
  ['via https://a.com/in/noah/.', 'via <https://a.com/in/noah/>.'],
  ['**https://a.com**', '**<https://a.com>**'],
  ['(https://a.com/x)', '(<https://a.com/x>)'],
  ['[site](https://a.com)', '[site](<https://a.com>)'],
  ['<https://a.com>', '<https://a.com>'],
  ['[https://a.com](https://a.com)', '[https://a.com](<https://a.com>)'],
])('%s', (input, expected) => expect(linkify(input)).toBe(expected));
