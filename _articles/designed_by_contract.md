---
title: "契約プログラミングが『銀の弾丸』であるという非常識な常識"
seo_title: "契約プログラミング入門｜C++17 の assert と C++26 の Contracts"
description: "契約による設計（Design by Contract）の事前条件・事後条件・クラス不変表明を、口座の出金処理を例に解説します。C++17 の assert と C++26 の Contracts を比較し、検査コストも考えます。"
published_on: "2026-12-11"
---

## はじめの戯言

　AI を利用したソフトウェア開発が主流になってもうしばらく経過しました。今となっては些細な修正でさえ、手直しをしていると嘲るような御仁も出現してきている様子であります。この是非はともかくとして、我々は従来より確信するのが非常に困難であったプロダクトの確かさというものを、さらに困難たらしめております。もはや動作そのものが確かであり、その振る舞いを観察し、適宜補正することで目的を達成することが当たり前となりつつあります。確かさなどというものを議論すること自体が局所的な分野を除いて瑣末なことと感じられるようです。  
　とは言ったものの、本当に要求が常に満たされるかを全く確認しないという恐怖に打ち勝つのは甚だ困難なわけであります。よって、AI に部分的には頼るとしても、我々が確信できる何らかの手段によって振る舞いの妥当性を検証し安心することが可能な手段があれば、朝の目覚めも多少改善することでしょう。その手段として今回持ち出すのが **契約プログラミング** あるいは **契約による設計** と呼ばれるものです。

## 契約による設計

　**契約による設計** は *Design by Contract* の和訳で *DbC* と略されるようですが、事前条件、事後条件およびクラス不変表明を確約する設計のことです。砕けた記述をすれば、実行前後の条件を明示的に記述し、それを満たさない場合はエラーとする手法です。*Bertrand Meyer* 氏によって *Eiffel* という言語にて提唱されました［[2](#ref-meyer), [1](#ref-pragmatic-programmer)］。簡単にかつ比較的安価で手に入る書籍では「[*達人プログラマー*](https://link.amazon/B0goc8b9I)」[[1](#ref-pragmatic-programmer)] に解説があります。

<aside class="book-link">
    <a class="card" href="https://link.amazon/B0goc8b9I" rel="sponsored">
        <img src="{{ '/assets/images/pragmatic-programmer-eyecatch.png' | relative_url }}" alt="" loading="lazy">
        <div class="card-content">『達人プログラマー』をAmazonで見る。</div>
    </a>
</aside>

## 事前条件・事後条件・クラス不変表明

　契約的設計 は大まかに **事前条件**、**事後条件** および **クラス不変表明** の３要素で構成される設計思想です。以下、それぞれの項目の説明です。

### 事前条件

　事前条件は、ある機能を呼び出す前に満足させておかなければならない条件のことです。例えばどのような値を渡せるか、操作の対象がどのような状態にあればよいかをある機能を実行する前に定めます。目的の処理はその条件が満たされていることを前提に処理を進めます。

### 事後条件

　事後条件は、事前条件が満たされた上で操作が完了した際に実行対象の機能が保証する内容のことです。返す値の性質や、操作によって対象の状態がどう変化するかを定めます。処理の実行を要求した側は、その保証内容の成立を前提とできます。

### クラス不変表明

　クラス不変条件は、クラスが呼び出し側に対して保証する条件のことです。より噛み砕いて記述すれば、オブジェクトが外から利用できる状態において保たれる条件です。オブジェクトを作り終えた時点で条件を成立させ、公開操作の始めと正常終了時に条件成立を保証します。処理中にはこの不変表明は保証せず、処理の途中で一時的に条件が崩れる場合を許容します。しかし、呼び出し側がオブジェクトを利用できる時点までには不変表明の成立を保証します。

### 残高を扱うクラスの例

　実際に契約的設計を利用する例として、残高を扱う小さなクラス `Account` を考えます。この例の `withdraw` 関数は、呼び出し側で引き出せる額を確認してから使う内部向けの関数です。残高が 100 のときに 30 を引き出せば、残高が 70 になり、`withdraw` は 70 を返します。

- **事前条件** として、引き出す額が正で、現在の残高以下であることを要求します。
- **事後条件** として、残高が指定額だけ減り、その残高が戻り値になることを要求します。
- **クラス不変表明** では、残高が 0 以上であることを要求します。

#### C++26 より前の書き方（C++17 の例）

　C++ を利用してソースコードを例示します。C++26 にて契約的設計を比較的簡単に利用できる機能が追加されていますが、C++26 以前のバージョンでは従来より C++ が備えている `assert` を利用して契約的設計を実現できます。`assert` を利用して関数本体の先頭と末尾に検査を書きます。更新前の残高を `before` に控えておけば、更新後の値との関係も確かめられます。コンパイル時にプリプロセッサマクロ `NDEBUG` を指定すると、これらの `assert` は無効になります［[3](#ref-cpp-contracts)］。

```cpp
#include <cassert>

class Account {
public:
    explicit Account(int initial) : balance_(initial) {
        assert(invariant());
    }

    int withdraw(int amount) {
        assert(invariant());
        assert(0 < amount && amount <= balance_);

        [[maybe_unused]] const int before = balance_;
        balance_ -= amount;

        assert(balance_ == before - amount);
        assert(invariant());
        return balance_;
    }

private:
    bool invariant() const noexcept {
      return balance_ >= 0;
    }

    int balance_;
};
```

#### C++26 の Contracts

　C++26 では `pre` を利用して事前条件を、`post` を利用して事後条件を記述できます。正常に戻る箇所が複数あっても、宣言に書いた `post` が各箇所に適用されます。`post(remaining: ...)` の `remaining` は戻り値を参照する名前です。この例では、「残高が 0 以上である」というクラスの不変条件を `invariant()` にまとめ、コンストラクタの事後条件とおよび `withdraw` の事前条件と事後条件で利用します。［[3](#ref-cpp-contracts)］。

```cpp
class Account {
public:
    explicit Account(int initial)
        post(invariant()) : balance_(initial)
    {}

    int withdraw(int amount)
        pre(invariant())
        pre(0 < amount && amount <= balance_)
        // remaining は戻り値を参照する。
        post(remaining: invariant() && remaining == balance_)
    {
        [[maybe_unused]] const int before = balance_;
        balance_ -= amount;
        contract_assert(balance_ == before - amount);
        return balance_;
    }

private:
    bool invariant() const noexcept 
      return balance_ >= 0;
    }

    int balance_;
};
```

　更新前の残高との比較には、関数本体で保存した `before` と `contract_assert` を利用しています。`post` は正常終了時に満たすべき条件を表し、表明を実際に評価するかは処理系の設定に従います。契約の式は状態を更新せず、条件の判定だけを行うようにします［[3](#ref-cpp-contracts)］。

## 契約的設計が必ずしも有効ではない場合

　このように契約的設計は機能実行の妥当性を保証するための素晴らしい手段ですが、実際の開発現場で出会ったことがある方は多くないのではないかと思います。その理由を考えてみましょう。

### 条件を列挙する難しさ

　`std::sort` に比較関数オブジェクト `comp` を渡す場合、呼び出し側は `comp` が整列対象の値に対して狭義弱順序を定めるようにする必要があります。`comp``(a, b)` は「`a` を `b` より先に並べる」という意味です。どの値も自分自身より先に並ぶことはないので、`comp``(x, x)` は常に偽でなければなりません。また、`a` が `b` より先で、`b` が `c` より先なら、`a` は `c` より先でなければなりません。  
　もう一つの条件は、同順位の決め方にも推移性があることです。`comp``(a, b)` と `comp``(b, a)` がどちらも偽なら、`a` と `b` はその比較基準では同順位です。`a` と `b` が同順位でなおかつ`b` と `c` も同順位ならば `a` と `c` も同順位でなければなりません。  
　例えば整数の点数を低い順に並べるとき、「１点差以内なら同順位」と決めたとします。すると、８０点と８１点は同順位で、８１点と８２点も同順位です。ところが、８０点と８２点を直接比べると２点差なので、８０点が先になります。この比較基準では同順位の推移性が崩れるため、`std::sort` の要件を満たしません。ある入力で結果が綺麗に並んで見えても、それだけでは比較関数がこの事前条件を満たしているかは判断できません［[4](#ref-cpp-algorithms)］。

### `sort` の検査にかかるコスト

　また契約的設計における検査はゼロコストではありません。次のソースコードは、整数の配列（`std::vector`）に対する整列と要素の保存の両方を検査する例です。元の列と比較するため、検査を有効にしたビルドでは、並べ替え前の配列がコピーされます。

```cpp
#include <algorithm>
#include <cassert>
#include <vector>

void checked_sort(std::vector<int>& values) {
#ifndef NDEBUG
    const auto before = values;
#endif

    std::sort(values.begin(), values.end());

#ifndef NDEBUG
    // ソート列かどうかを検証
    assert(std::is_sorted(values.cbegin(), values.cend()));
    // 元の要素の順列となっているか検証
    assert(std::is_permutation(before.cbegin(), before.cend(), values.cbegin(), values.cend()));
#endif
}
```

　処理対象の配列が持つ要素数を `n` とすると、`std::sort` の時間計算量は `O(n log n)` です。並び順を検証する関数 `std::is_sorted` の時間計算量は `O(n)` です。元の配列の保存には `O(n)` の時間と追加の記憶領域が必要で、この例で要素の保存を確かめる `std::is_permutation` は最悪で `O(n²)` 時間計算量を要します。大きな配列を何度も並べ替える場面では、検査のほうが本体より重くなり得ます［[4](#ref-cpp-algorithms)］。  
　`std::sort` 関数に渡す比較関数オブジェクトの推移性まで実行時に調べようとして入力中の三つ組を総当たりすれば、比較関数オブジェクトの呼び出しに要する時間計算量は `O(n³)` に達します。さらにそれで確認できる対象はその時の入力に限られます。安価な検査はリリースビルドでも有効にし、全体を調べる重い検査は、テストや調査の際に使うなど、確かめたい性質とコストに応じて使い分けるのが現実的です。

## あとがき

　AI に実装を任せるときも、当然ながらどのような振る舞いを約束するかは（少なからず今の所）人間が考える必要があります。その約束を自然言語で整理する契約的設計を利用すれば、内部の実装が書き換わった後もどこを確かめれば良いかは明白です。朝の目覚めがいくらか改善するとすればこういう小さな確かさが１つずつ増えたおかげかもしれません。  
　最後となりますが、本稿の表題は、岡部健さんの著書「関数型プログラミングが『銀の弾丸』であるという非常識な常識2022」へのオマージュです［[5](#ref-functional-programming)］。  


<aside class="book-link">
    <a class="card" href="https://link.amazon/B0goc8b9I" rel="sponsored">
        <img src="{{ '/assets/images/pragmatic-programmer-eyecatch.png' | relative_url }}" alt="" loading="lazy">
        <div class="card-content">『達人プログラマー』をAmazonで見る。</div>
    </a>
</aside>

## 参考文献

1. {: #ref-pragmatic-programmer} Thomas, David, and Andrew Hunt. *The Pragmatic Programmer: Your Journey to Mastery*. 2nd ed. (20th Anniversary Edition), Addison-Wesley Professional, 2019. ISBN 978-0-13-595705-9. [原著の書誌情報](https://www.informit.com/store/pragmatic-programmer-your-journey-to-mastery-20th-9780135957059)

   原著第2版の邦訳は、村上雅章訳『達人プログラマー（第2版） 熟達に向けたあなたの旅』としてオーム社から2020年11月に刊行されています。ISBN 978-4-274-22629-8。[オーム社の書誌情報](https://www.ohmsha.co.jp/book/9784274226298.html)

2. {: #ref-meyer} Meyer, Bertrand. *Object-Oriented Software Construction*. 2nd ed., Prentice Hall PTR, 1997. ISBN 978-0-13-629155-8. [原著の書誌情報](https://www.informit.com/store/object-oriented-software-construction-9780136291558)

   原著第2版の邦訳は、酒匂寛訳『オブジェクト指向入門 第2版』として翔泳社から全2巻で刊行されています。

   - 『オブジェクト指向入門 第2版 原則・コンセプト』、2007年1月。ISBN 978-4-7981-1111-7。[翔泳社の書誌情報](https://www.shoeisha.co.jp/book/detail/9784798111117)
   - 『オブジェクト指向入門 第2版 方法論・実践』、2008年8月。ISBN 978-4-7981-1112-4。[翔泳社の書誌情報](https://www.shoeisha.co.jp/book/detail/9784798111124)

3. {: #ref-cpp-contracts} Berne, Joshua, et al. *Contracts for C++*. WG21 P2900R14, 2025. [提案書](https://wg21.link/P2900R14) · [関数の事前・事後条件](https://eel.is/c++draft/dcl.contract.func) · [契約表明の評価](https://eel.is/c++draft/basic.contract.eval) · [`contract_assert`](https://eel.is/c++draft/stmt.contract.assert) · [`assert` マクロ](https://eel.is/c++draft/assertions.assert) · [GCC の契約オプション](https://gcc.gnu.org/onlinedocs/gcc/C_002b_002b-Dialect-Options.html#index-fcontracts)

4. {: #ref-cpp-algorithms} ISO/IEC JTC 1/SC 22/WG 21. *Working Draft, Programming Languages — C++*. [比較器の要件](https://eel.is/c++draft/alg.sorting.general) · [`sort`](https://eel.is/c++draft/sort) · [`is_sorted`](https://eel.is/c++draft/is.sorted) · [`is_permutation`](https://eel.is/c++draft/alg.is.permutation)

5. {: #ref-functional-programming} 岡部健「関数型プログラミングが『銀の弾丸』であるという非常識な常識2022」2021年公開. [本文](https://kentutorialbook.github.io/functionalprogramming2022/)
