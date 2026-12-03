from answer import _get_client, _model_list

REWRITE_PROMPT = """You help a search engine over computer science textbooks (data structures, algorithms,
computer networks, operating systems).
A student asked a short question. Rewrite it as 2 different, complete, natural-language questions that a
textbook section would directly answer. Be specific, name the mechanism or protocol involved, and keep each
question under 20 words. Do not write keyword lists.
Reply with exactly 2 lines, one question per line, no numbering and no extra text."""


def expand_query(question):
    """Returns up to 2 rewritten questions. Returns [] if the LLM call fails."""
    client = _get_client()
    for model in _model_list():
        try:
            response = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": REWRITE_PROMPT},
                    {"role": "user", "content": question},
                ],
                temperature=0,
            )
            lines = [l.strip(" -*0123456789.\t") for l in response.choices[0].message.content.splitlines()]
            return [l for l in lines if len(l) > 3][:2]
        except Exception as e:
            print(f"[rewrite] {model} failed: {str(e)[:120]}")
    return []


if __name__ == "__main__":
    for q in ["What is flow control?", "What is a heap?"]:
        print(q, "->", expand_query(q))