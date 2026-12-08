package joystie.child.app.session

enum class ChildGender {
    Boy,
    Girl,
    Unknown,
    ;

    companion object {
        fun fromStored(value: String?): ChildGender = when (value) {
            "boy" -> Boy
            "girl" -> Girl
            else -> Unknown
        }
    }
}

fun <T> ChildGender.pick(boy: T, girl: T, neutral: T): T = when (this) {
    ChildGender.Boy -> boy
    ChildGender.Girl -> girl
    ChildGender.Unknown -> neutral
}
