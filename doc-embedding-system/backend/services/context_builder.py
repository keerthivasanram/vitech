def build_context(results):

    context = ""

    for i, r in enumerate(results):
        context += f"\n[Source {i+1}]\n{r['text']}\n"

    return context
