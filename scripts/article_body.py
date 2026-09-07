"""Extract only the event's editorial body, never navigation or page metadata."""
from html.parser import HTMLParser
import re


class EventBodyParser(HTMLParser):
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
    BLOCK = {"p", "div", "li", "h2", "h3", "h4", "blockquote"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.root = None
        self.parts = []
        self.found = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()
        if self.root is None and not self.found and "text-body" in classes and "editorial-html" in classes:
            self.root = len(self.stack)
            self.found = True
        if self.root is not None and (tag in self.BLOCK or tag == "br"):
            self.parts.append("\n")
        if tag not in self.VOID:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag not in self.stack:
            return
        index = len(self.stack) - 1 - self.stack[::-1].index(tag)
        if self.root is not None:
            if tag in self.BLOCK:
                self.parts.append("\n")
            if index <= self.root:
                self.root = None
        del self.stack[index:]

    def handle_data(self, data):
        if self.root is not None and not {"script", "style", "noscript"}.intersection(self.stack):
            self.parts.append(data)


def parse_article_body(html):
    parser = EventBodyParser()
    parser.feed(html)
    if not parser.found:
        raise ValueError("Event body not found")
    paragraphs = [re.sub(r"\s+", " ", part).strip() for part in "".join(parser.parts).split("\n")]
    return [part for part in paragraphs if part]
